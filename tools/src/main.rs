//! chess-tools: ferramentas em Rust para o motor de xadrez.
//!
//! Subcomandos:
//!  - `play`: roda partidas entre dois motores UCI (versões do mesmo motor, ou
//!    contra outro programa como o Stockfish) com um juiz independente. Imprime o
//!    placar, a diferença de Elo com margem de erro e confere se alguma partida
//!    teve lance ilegal, estouro de tempo ou motor travado/caído.
//!  - `check-analysis`: confere a análise do motor (go infinite, stop, MultiPV).

mod analysis_check;
mod game;
mod pgn;
mod stats;
mod uci_engine;

use std::collections::{BTreeMap, HashSet};
use std::path::{Path, PathBuf};
use std::process::ExitCode;
use std::sync::atomic::{AtomicUsize, Ordering};
use std::sync::Mutex;
use std::thread;

use game::{play_game, GameConfig, GameReport, Reason, TimeControl, Winner};
use stats::{estimate, show_elo, Tally};
use uci_engine::UciEngine;

const USAGE: &str = "\
Uso: chess-tools play --engine1 CAMINHO [opções]
     chess-tools check-analysis --engine CAMINHO [--cycles N] [--only TEXTO]   (confere go infinite, stop e MultiPV)

  --engine1 CAMINHO       primeiro motor (obrigatório)
  --engine2 CAMINHO       segundo motor (padrão: o mesmo que o primeiro, partida contra si)
  --engine1-option N=V    opção UCI do motor 1 (pode repetir), ex.: Threads=1
  --engine2-option N=V    opção UCI do motor 2, ex.: UCI_LimitStrength=true e UCI_Elo=1500
                          (o nome precisa ser uma opção que o motor anuncia; senão a
                          execução para, porque um motor UCI ignora nomes desconhecidos)
  --games N               número de partidas (padrão 10). Motores diferentes: cada par
                          de partidas usa a mesma abertura com as cores trocadas
  --tc BASE+INC           controle de tempo por lado, em milissegundos (padrão 1000+20)
  --random-plies N        meios-lances aleatórios na abertura (padrão 6)
  --max-plies N           limite de meios-lances por partida (padrão 500)
  --seed N                semente das aberturas (padrão 1); é impressa para reproduzir
  --concurrency N         partidas ao mesmo tempo (padrão 1; afeta o tempo medido)
  --pgn ARQUIVO           grava todas as partidas em PGN
  --verbose               imprime os lances de todas as partidas, não só das falhas

Saída: código 0 se nenhuma partida teve lance ilegal, estouro de tempo ou falha
do motor (de qualquer um dos dois); código 1 caso contrário; 2 para erro de uso.";

type Options = Vec<(String, String)>;

struct Args {
    engine1: PathBuf,
    engine2: PathBuf,
    options1: Options,
    options2: Options,
    games: usize,
    tc: TimeControl,
    random_plies: usize,
    max_plies: usize,
    seed: u64,
    concurrency: usize,
    pgn: Option<PathBuf>,
    verbose: bool,
}

fn parse_option(text: &str) -> Result<(String, String), String> {
    match text.split_once('=') {
        Some((name, value)) if !name.trim().is_empty() => Ok((name.trim().to_string(), value.trim().to_string())),
        _ => Err(format!("opção de motor inválida {text:?}: use NOME=VALOR")),
    }
}

fn parse_args(argv: &[String]) -> Result<Args, String> {
    let mut it = argv.iter().skip(1);
    match it.next().map(String::as_str) {
        Some("play") => {}
        Some("--help") | Some("-h") | None => return Err(String::new()),
        Some(other) => return Err(format!("subcomando desconhecido: {other}")),
    }

    let (mut engine1, mut engine2) = (None, None);
    let mut args = Args {
        engine1: PathBuf::new(),
        engine2: PathBuf::new(),
        options1: Vec::new(),
        options2: Vec::new(),
        games: 10,
        tc: TimeControl { base_ms: 1000, inc_ms: 20 },
        random_plies: 6,
        max_plies: 500,
        seed: 1,
        concurrency: 1,
        pgn: None,
        verbose: false,
    };

    while let Some(flag) = it.next() {
        let mut value = |name: &str| it.next().cloned().ok_or_else(|| format!("{name} precisa de um valor"));
        let number = |name: &str, text: String| {
            text.parse::<u64>().map_err(|_| format!("{name}: número inválido {text:?}"))
        };
        match flag.as_str() {
            "--engine1" => engine1 = Some(PathBuf::from(value("--engine1")?)),
            "--engine2" => engine2 = Some(PathBuf::from(value("--engine2")?)),
            "--engine1-option" => args.options1.push(parse_option(&value("--engine1-option")?)?),
            "--engine2-option" => args.options2.push(parse_option(&value("--engine2-option")?)?),
            "--games" => args.games = number("--games", value("--games")?)? as usize,
            "--tc" => args.tc = TimeControl::parse(&value("--tc")?)?,
            "--random-plies" => args.random_plies = number("--random-plies", value("--random-plies")?)? as usize,
            "--max-plies" => args.max_plies = number("--max-plies", value("--max-plies")?)? as usize,
            "--seed" => args.seed = number("--seed", value("--seed")?)?,
            "--concurrency" => args.concurrency = (number("--concurrency", value("--concurrency")?)? as usize).max(1),
            "--pgn" => args.pgn = Some(PathBuf::from(value("--pgn")?)),
            "--verbose" => args.verbose = true,
            "--help" | "-h" => return Err(String::new()),
            other => return Err(format!("opção desconhecida: {other}")),
        }
    }

    let engine1 = engine1.ok_or("falta --engine1")?;
    // Caminho relativo vira absoluto, senão o sistema procuraria o programa no PATH.
    let absolute = |p: PathBuf| std::fs::canonicalize(&p).map_err(|e| format!("{}: {e}", p.display()));
    args.engine2 = absolute(engine2.unwrap_or_else(|| engine1.clone()))?;
    args.engine1 = absolute(engine1)?;
    Ok(args)
}

/// O que se sabe de um motor depois de iniciá-lo uma vez: nome e opções já com o nome oficial.
struct Probe {
    name: String,
    options: Options,
}

/// Inicia o motor e confere as opções pedidas ANTES de jogar. Um erro aqui para tudo.
fn probe(path: &Path, options: &Options, which: &str) -> Result<Probe, String> {
    let mut engine = UciEngine::start(path).map_err(|e| format!("{which}: não iniciou: {e}"))?;
    let mut canonical: Options = Vec::new();
    for (name, value) in options {
        let official = engine
            .canonical_option(name)
            .ok_or_else(|| {
                format!("{which} ({}): a opção {name:?} não existe. Opções do motor: {}", engine.name, engine.options.join(", "))
            })?
            .to_string();
        canonical.push((official, value.clone()));
    }
    // UCI_Elo só tem efeito com UCI_LimitStrength ligado; sem isso o motor jogaria na força total.
    let has = |key: &str, want: Option<&str>| {
        canonical.iter().any(|(k, v)| k.eq_ignore_ascii_case(key) && want.is_none_or(|w| v.eq_ignore_ascii_case(w)))
    };
    if has("UCI_Elo", None) && !has("UCI_LimitStrength", Some("true")) {
        return Err(format!("{which}: UCI_Elo só vale com UCI_LimitStrength=true; sem isso o motor joga na força total"));
    }
    // Aplica de verdade uma vez, para pegar valor fora do intervalo ou recusado.
    for (name, value) in &canonical {
        engine.set_option(name, value)?;
    }
    Ok(Probe { name: engine.name.clone(), options: canonical })
}

fn options_text(o: &Options) -> String {
    if o.is_empty() { "(padrão)".to_string() } else { o.iter().map(|(k, v)| format!("{k}={v}")).collect::<Vec<_>>().join("; ") }
}

struct Played {
    index: usize,
    engine1_white: bool,
    report: GameReport,
}

/// O motor `culprit` (0 ou 1) não conseguiu ser preparado: derrota dele, falha registrada.
fn setup_failure(index: usize, engine1_white: bool, culprit: usize, detail: String) -> Played {
    let culprit_is_white = (culprit == 0) == engine1_white;
    Played {
        index,
        engine1_white,
        report: GameReport {
            winner: if culprit_is_white { Winner::Black } else { Winner::White },
            reason: Reason::EngineFailure,
            moves: Vec::new(),
            detail,
            min_clock_us: i64::MAX,
        },
    }
}

/// Jogo `index`: o motor 1 joga de brancas nos jogos pares. Entre motores
/// diferentes, os jogos 2k e 2k+1 usam a mesma abertura com as cores trocadas
/// (comparação justa). Se os dois lados são o mesmo programa, trocar as cores
/// só repetiria a mesma partida espelhada, então cada jogo tem abertura própria.
fn run_one(args: &Args, p1: &Probe, p2: &Probe, index: usize) -> Played {
    let engine1_white = index.is_multiple_of(2);
    let same_engine = args.engine1 == args.engine2;
    let opening = if same_engine { index } else { index / 2 };
    let cfg = GameConfig {
        tc: args.tc,
        max_plies: args.max_plies,
        random_plies: args.random_plies,
        seed: args.seed.wrapping_add(opening as u64),
    };

    let start = |path: &PathBuf, probe: &Probe, who: usize| -> Result<UciEngine, Played> {
        let mut e = UciEngine::start(path).map_err(|err| setup_failure(index, engine1_white, who, format!("motor {} não iniciou: {err}", who + 1)))?;
        for (name, value) in &probe.options {
            e.set_option(name, value).map_err(|err| setup_failure(index, engine1_white, who, err))?;
        }
        Ok(e)
    };
    let mut e1 = match start(&args.engine1, p1, 0) {
        Ok(e) => e,
        Err(played) => return played,
    };
    let mut e2 = match start(&args.engine2, p2, 1) {
        Ok(e) => e,
        Err(played) => return played,
    };

    let report = if engine1_white {
        play_game(&mut e1, &mut e2, &cfg)
    } else {
        play_game(&mut e2, &mut e1, &cfg)
    };
    Played { index, engine1_white, report }
}

#[derive(Clone, Copy, PartialEq, Eq)]
enum Outcome {
    Engine1,
    Engine2,
    Draw,
}

fn outcome(p: &Played) -> Outcome {
    match (p.report.winner, p.engine1_white) {
        (Winner::Draw, _) => Outcome::Draw,
        (Winner::White, true) | (Winner::Black, false) => Outcome::Engine1,
        _ => Outcome::Engine2,
    }
}

/// Qual motor causou a falha (0 ou 1), se a partida terminou por falha.
fn faulty_engine(p: &Played) -> Option<usize> {
    if !p.report.reason.is_fault() {
        return None;
    }
    match outcome(p) {
        Outcome::Engine1 => Some(1),
        Outcome::Engine2 => Some(0),
        Outcome::Draw => None,
    }
}

fn main() -> ExitCode {
    let argv: Vec<String> = std::env::args().collect();
    if argv.get(1).map(String::as_str) == Some("check-analysis") {
        return analysis_check::run(&argv[2..]);
    }

    let args = match parse_args(&argv) {
        Ok(a) => a,
        Err(msg) => {
            if !msg.is_empty() {
                eprintln!("erro: {msg}\n");
            }
            eprintln!("{USAGE}");
            return ExitCode::from(2);
        }
    };

    let (p1, p2) = match (probe(&args.engine1, &args.options1, "motor 1"), probe(&args.engine2, &args.options2, "motor 2")) {
        (Ok(a), Ok(b)) => (a, b),
        (Err(e), _) | (_, Err(e)) => {
            eprintln!("erro: {e}");
            return ExitCode::from(2);
        }
    };

    println!(
        "{} partidas, relógio {}+{} ms por lado, abertura aleatória de {} meios-lances, semente {}",
        args.games, args.tc.base_ms, args.tc.inc_ms, args.random_plies, args.seed
    );
    println!("motor 1: {} | {} | opções: {}", p1.name, args.engine1.display(), options_text(&p1.options));
    println!("motor 2: {} | {} | opções: {}", p2.name, args.engine2.display(), options_text(&p2.options));
    if args.engine1 == args.engine2 {
        println!("(mesmo programa nos dois lados: cada partida tem uma abertura diferente)");
    }
    println!();

    let next = AtomicUsize::new(0);
    let results: Mutex<Vec<Played>> = Mutex::new(Vec::new());
    let print_lock = Mutex::new(());

    thread::scope(|scope| {
        for _ in 0..args.concurrency.min(args.games.max(1)) {
            scope.spawn(|| loop {
                let index = next.fetch_add(1, Ordering::SeqCst);
                if index >= args.games {
                    break;
                }
                let played = run_one(&args, &p1, &p2, index);

                let _guard = print_lock.lock().unwrap();
                print_game(&args, &played);
                results.lock().unwrap().push(played);
            });
        }
    });

    let mut results = results.into_inner().unwrap();
    results.sort_by_key(|p| p.index);

    if let Some(path) = &args.pgn {
        let games: String = results
            .iter()
            .map(|p| {
                let (white, black, white_opts, black_opts) = if p.engine1_white {
                    (&p1, &p2, &p1.options, &p2.options)
                } else {
                    (&p2, &p1, &p2.options, &p1.options)
                };
                pgn::render(&pgn::PgnGame {
                    round: p.index + 1,
                    white: &white.name,
                    black: &black.name,
                    report: &p.report,
                    extra: vec![
                        ("TimeControlMs".into(), format!("{}+{}", args.tc.base_ms, args.tc.inc_ms)),
                        ("Seed".into(), args.seed.to_string()),
                        ("RandomPlies".into(), args.random_plies.to_string()),
                        ("WhiteOptions".into(), options_text(white_opts)),
                        ("BlackOptions".into(), options_text(black_opts)),
                    ],
                })
            })
            .collect();
        match std::fs::write(path, games) {
            Ok(()) => println!("\nPGN gravado em {}", path.display()),
            Err(e) => eprintln!("\nnão consegui gravar o PGN em {}: {e}", path.display()),
        }
    }

    summarize(&p1, &p2, &results)
}

fn print_game(args: &Args, p: &Played) {
    let r = &p.report;
    let who = match outcome(p) {
        Outcome::Engine1 => "motor 1 vence",
        Outcome::Engine2 => "motor 2 vence",
        Outcome::Draw => "empate",
    };
    println!(
        "Jogo {:>3} (motor 1 de {}): {} por {} em {} meios-lances",
        p.index + 1,
        if p.engine1_white { "brancas" } else { "pretas " },
        who,
        r.reason.label(),
        r.moves.len()
    );
    if r.reason.is_fault() {
        println!("      !!! {}", r.detail);
        println!("      lances: {}", r.moves.join(" "));
        println!("      (reproduzir: mesmos argumentos, --seed {}, jogo de número {})", args.seed, p.index + 1);
    } else if args.verbose {
        println!("      lances: {}", r.moves.join(" "));
    }
}

fn summarize(p1: &Probe, p2: &Probe, results: &[Played]) -> ExitCode {
    let mut tally = Tally::default();
    let mut reasons: BTreeMap<Reason, usize> = BTreeMap::new();
    // faults[motor][tipo]: 0 = lance ilegal, 1 = estouro de tempo, 2 = falha/travada
    let mut faults = [[0usize; 3]; 2];
    let (mut shortest, mut longest, mut total_plies) = (usize::MAX, 0, 0);
    let mut min_clock = i64::MAX;
    let mut distinct = HashSet::new();

    for p in results {
        match outcome(p) {
            Outcome::Engine1 => tally.wins += 1,
            Outcome::Engine2 => tally.losses += 1,
            Outcome::Draw => tally.draws += 1,
        }
        *reasons.entry(p.report.reason).or_default() += 1;
        if let Some(e) = faulty_engine(p) {
            let kind = match p.report.reason {
                Reason::IllegalMove => 0,
                Reason::TimeLoss => 1,
                _ => 2,
            };
            faults[e][kind] += 1;
        }
        let plies = p.report.moves.len();
        shortest = shortest.min(plies);
        longest = longest.max(plies);
        total_plies += plies;
        min_clock = min_clock.min(p.report.min_clock_us);
        distinct.insert(p.report.moves.join(" "));
    }

    println!("\n=== Resumo ({} partidas, {} distintas) ===", results.len(), distinct.len());
    println!("Motor 1 ({}): +{} ={} -{}", p1.name, tally.wins, tally.draws, tally.losses);
    println!("Motor 2 ({})", p2.name);
    match estimate(&tally) {
        Some(e) => {
            println!(
                "Placar do motor 1: {:.1}%  |  diferença de Elo (motor 1 menos motor 2): {} [{} a {}] (95%, trinomial)  |  chance de o motor 1 ser melhor: {:.1}%",
                e.score * 100.0,
                show_elo(e.elo),
                show_elo(e.elo_low),
                show_elo(e.elo_high),
                e.los * 100.0
            );
            if e.bounded {
                println!("  Atenção: placar de 0% ou 100%. O Elo é só um limite, não uma medida (faltam partidas ou os motores são muito diferentes).");
            }
            if results.len() < 30 {
                println!("  Atenção: poucas partidas; a margem de erro é grande.");
            }
            println!("  O Elo é a diferença entre estes dois motores neste controle de tempo, não um valor absoluto. Aberturas pareadas deixam a margem um pouco otimista.");
        }
        None => println!("Nenhuma partida jogada."),
    }

    println!("Como terminaram:");
    for (reason, n) in &reasons {
        println!("  {:<24} {}", reason.label(), n);
    }
    if !results.is_empty() {
        println!(
            "Meios-lances por partida: média {}, menor {shortest}, maior {longest}",
            total_plies / results.len()
        );
    }
    if min_clock != i64::MAX {
        println!("Menor sobra de relógio depois de um lance: {:.1} ms", min_clock as f64 / 1000.0);
    }

    let mut any_fault = false;
    for (i, name) in [&p1.name, &p2.name].into_iter().enumerate() {
        let [ill, time, fail] = faults[i];
        println!("Falhas do motor {} ({name}): lances ilegais {ill} | estouros de tempo {time} | falhas/travadas {fail}", i + 1);
        any_fault |= ill + time + fail > 0;
        if time > 0 {
            println!("  Estouro de tempo do motor {}: o controle de tempo pode ser curto demais para ele. Se foi o adversário (por exemplo o Stockfish), o resultado NÃO é confiável: aumente --tc ou a opção Move Overhead.", i + 1);
        }
    }

    if any_fault {
        println!("RESULTADO: FALHOU");
        ExitCode::from(1)
    } else {
        println!("RESULTADO: OK");
        ExitCode::SUCCESS
    }
}
