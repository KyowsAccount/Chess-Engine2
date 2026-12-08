//! chess-tools: ferramentas em Rust para o motor de xadrez.
//!
//! Subcomandos:
//!  - `play`: roda partidas entre dois motores UCI (podem ser o mesmo programa)
//!    com um juiz independente, e confere se alguma partida teve lance ilegal,
//!    estouro de tempo ou motor travado/caído. É a semente da ferramenta da
//!    meta 4 (versões entre si e contra o Stockfish).
//!  - `check-analysis`: confere a análise do motor (go infinite, stop, MultiPV).

mod analysis_check;
mod game;
mod uci_engine;

use std::collections::BTreeMap;
use std::path::PathBuf;
use std::process::ExitCode;
use std::sync::atomic::{AtomicUsize, Ordering};
use std::sync::Mutex;
use std::thread;

use game::{play_game, GameConfig, GameReport, Reason, TimeControl, Winner};
use uci_engine::UciEngine;

const USAGE: &str = "\
Uso: chess-tools play --engine1 CAMINHO [opções]

  --engine1 CAMINHO     primeiro motor (obrigatório)
  --engine2 CAMINHO     segundo motor (padrão: o mesmo que o primeiro, partida contra si)
  --games N             número de partidas (padrão 10); cada par de partidas usa a
                        mesma abertura com as cores trocadas
  --tc BASE+INC         controle de tempo por lado, em milissegundos (padrão 1000+20)
  --random-plies N      meios-lances aleatórios na abertura (padrão 6)
  --max-plies N         limite de meios-lances por partida (padrão 500)
  --seed N              semente das aberturas (padrão 1); é impressa para reproduzir
  --concurrency N       partidas ao mesmo tempo (padrão 1; cuidado: afeta o tempo medido)
  --verbose             imprime os lances de todas as partidas, não só das falhas

Saída: código 0 se nenhuma partida teve lance ilegal, estouro de tempo ou falha
do motor; código 1 caso contrário.";

struct Args {
    engine1: PathBuf,
    engine2: PathBuf,
    games: usize,
    tc: TimeControl,
    random_plies: usize,
    max_plies: usize,
    seed: u64,
    concurrency: usize,
    verbose: bool,
}

fn parse_args() -> Result<Args, String> {
    let mut it = std::env::args().skip(1);
    match it.next().as_deref() {
        Some("play") => {}
        Some("--help") | Some("-h") | None => return Err(String::new()),
        Some(other) => return Err(format!("subcomando desconhecido: {other}")),
    }

    let (mut engine1, mut engine2) = (None, None);
    let mut args = Args {
        engine1: PathBuf::new(),
        engine2: PathBuf::new(),
        games: 10,
        tc: TimeControl { base_ms: 1000, inc_ms: 20 },
        random_plies: 6,
        max_plies: 500,
        seed: 1,
        concurrency: 1,
        verbose: false,
    };

    while let Some(flag) = it.next() {
        let mut value = |name: &str| it.next().ok_or_else(|| format!("{name} precisa de um valor"));
        let number = |name: &str, text: String| {
            text.parse::<u64>().map_err(|_| format!("{name}: número inválido {text:?}"))
        };
        match flag.as_str() {
            "--engine1" => engine1 = Some(PathBuf::from(value("--engine1")?)),
            "--engine2" => engine2 = Some(PathBuf::from(value("--engine2")?)),
            "--games" => args.games = number("--games", value("--games")?)? as usize,
            "--tc" => args.tc = TimeControl::parse(&value("--tc")?)?,
            "--random-plies" => args.random_plies = number("--random-plies", value("--random-plies")?)? as usize,
            "--max-plies" => args.max_plies = number("--max-plies", value("--max-plies")?)? as usize,
            "--seed" => args.seed = number("--seed", value("--seed")?)?,
            "--concurrency" => args.concurrency = (number("--concurrency", value("--concurrency")?)? as usize).max(1),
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

struct Played {
    index: usize,
    engine1_white: bool,
    report: GameReport,
}

/// Jogo `index`: o motor 1 joga de brancas nos jogos pares. Entre motores
/// diferentes, os jogos 2k e 2k+1 usam a mesma abertura com as cores trocadas
/// (comparação justa). Se os dois lados são o mesmo programa, trocar as cores
/// só repetiria a mesma partida espelhada, então cada jogo tem abertura própria.
fn run_one(args: &Args, index: usize) -> Played {
    let engine1_white = index % 2 == 0;
    let same_engine = args.engine1 == args.engine2;
    let opening = if same_engine { index } else { index / 2 };
    let cfg = GameConfig {
        tc: args.tc,
        max_plies: args.max_plies,
        random_plies: args.random_plies,
        seed: args.seed.wrapping_add(opening as u64),
    };

    let failed = |who: &str, err: &dyn std::fmt::Display| Played {
        index,
        engine1_white,
        report: GameReport {
            winner: Winner::Draw,
            reason: Reason::EngineFailure,
            moves: Vec::new(),
            detail: format!("{who} não iniciou: {err}"),
            min_clock_us: i64::MAX,
        },
    };

    let mut e1 = match UciEngine::start(&args.engine1) {
        Ok(e) => e,
        Err(err) => return failed("motor 1", &err),
    };
    let mut e2 = match UciEngine::start(&args.engine2) {
        Ok(e) => e,
        Err(err) => return failed("motor 2", &err),
    };

    let report = if engine1_white {
        play_game(&mut e1, &mut e2, &cfg)
    } else {
        play_game(&mut e2, &mut e1, &cfg)
    };
    Played { index, engine1_white, report }
}

fn main() -> ExitCode {
    let argv: Vec<String> = std::env::args().collect();
    if argv.get(1).map(String::as_str) == Some("check-analysis") {
        return analysis_check::run(&argv[2..]);
    }

    let args = match parse_args() {
        Ok(a) => a,
        Err(msg) => {
            if !msg.is_empty() {
                eprintln!("erro: {msg}\n");
            }
            eprintln!("{USAGE}");
            return ExitCode::from(2);
        }
    };

    println!(
        "{} partidas, relógio {}+{} ms por lado, abertura aleatória de {} meios-lances, semente {}",
        args.games, args.tc.base_ms, args.tc.inc_ms, args.random_plies, args.seed
    );
    println!("motor 1: {}\nmotor 2: {}", args.engine1.display(), args.engine2.display());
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
                let played = run_one(&args, index);

                let _guard = print_lock.lock().unwrap();
                print_game(&args, &played);
                results.lock().unwrap().push(played);
            });
        }
    });

    let mut results = results.into_inner().unwrap();
    results.sort_by_key(|p| p.index);
    summarize(&results)
}

fn result_text(p: &Played) -> &'static str {
    match (p.report.winner, p.engine1_white) {
        (Winner::Draw, _) => "empate",
        (Winner::White, true) | (Winner::Black, false) => "motor 1 vence",
        _ => "motor 2 vence",
    }
}

fn print_game(args: &Args, p: &Played) {
    let r = &p.report;
    let plies = r.moves.len();
    println!(
        "Jogo {:>3} (motor 1 de {}): {} por {} em {} meios-lances",
        p.index + 1,
        if p.engine1_white { "brancas" } else { "pretas " },
        result_text(p),
        r.reason.label(),
        plies
    );
    if r.reason.is_fault() {
        println!("      !!! {}", r.detail);
        println!("      lances: {}", r.moves.join(" "));
        println!("      (reproduzir: mesmos argumentos, --seed {}, jogo de número {})", args.seed, p.index + 1);
    } else if args.verbose {
        println!("      lances: {}", r.moves.join(" "));
    }
}

fn summarize(results: &[Played]) -> ExitCode {
    let (mut wins, mut draws, mut losses) = (0, 0, 0);
    let mut reasons: BTreeMap<Reason, usize> = BTreeMap::new();
    let mut faults: BTreeMap<Reason, usize> = BTreeMap::new();
    let (mut shortest, mut longest, mut total_plies) = (usize::MAX, 0, 0);
    let mut min_clock = i64::MAX;
    let mut distinct = std::collections::HashSet::new();

    for p in results {
        match result_text(p) {
            "motor 1 vence" => wins += 1,
            "motor 2 vence" => losses += 1,
            _ => draws += 1,
        }
        *reasons.entry(p.report.reason).or_default() += 1;
        if p.report.reason.is_fault() {
            *faults.entry(p.report.reason).or_default() += 1;
        }
        let plies = p.report.moves.len();
        shortest = shortest.min(plies);
        longest = longest.max(plies);
        total_plies += plies;
        min_clock = min_clock.min(p.report.min_clock_us);
        distinct.insert(p.report.moves.join(" "));
    }

    println!("\n=== Resumo ({} partidas, {} distintas) ===", results.len(), distinct.len());
    println!("Motor 1: +{wins} ={draws} -{losses}");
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

    let ill = faults.get(&Reason::IllegalMove).copied().unwrap_or(0);
    let time = faults.get(&Reason::TimeLoss).copied().unwrap_or(0);
    let fail = faults.get(&Reason::EngineFailure).copied().unwrap_or(0);
    println!("Lances ilegais: {ill} | Estouros de tempo: {time} | Falhas/travadas do motor: {fail}");

    if ill + time + fail == 0 {
        println!("RESULTADO: OK");
        ExitCode::SUCCESS
    } else {
        println!("RESULTADO: FALHOU");
        ExitCode::from(1)
    }
}
