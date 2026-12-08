//! Verificação da análise (meta 3): busca contínua, `stop` e MultiPV.
//!
//! Cada cenário inicia um motor novo e confere o que ele imprime usando o juiz
//! independente (cozy-chess): toda linha de análise (PV) e todo `bestmove`
//! precisam ser legais, `stop` tem prazo, `go infinite` não pode responder
//! sozinho, e assim por diante. Sai com código 1 se algum cenário falhar.

use std::path::{Path, PathBuf};
use std::process::ExitCode;
use std::thread::sleep;
use std::time::{Duration, Instant};

use cozy_chess::{Board, GameStatus};

use crate::game::{judge_move, legal_moves, Rng};
use crate::uci_engine::{EngineError, UciEngine};

/// Do "stop" até o "bestmove" chegar.
const STOP_LATENCY_MAX: Duration = Duration::from_millis(150);
/// Resposta a "isready" com a busca rodando.
const ISREADY_LATENCY_MAX: Duration = Duration::from_millis(100);

const MATE_IN_1: &str = "6k1/5ppp/8/8/8/8/5PPP/R5K1 w - - 0 1";
const KIWIPETE: &str = "r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1";
/// Posição em que as pretas têm um único lance legal (Rei para a7). Conferido no início de `run`.
const ONE_LEGAL_MOVE: &str = "k7/2K5/8/8/8/8/8/1R6 b - - 0 1";

#[derive(Debug, Clone, Copy, PartialEq)]
enum Score {
    Cp(i32),
    Mate(i32),
}

#[derive(Debug, Clone)]
struct Info {
    depth: u32,
    multipv: u32,
    score: Score,
    nodes: u64,
    pv: Vec<String>,
}

fn parse_info(line: &str) -> Option<Info> {
    let t: Vec<&str> = line.split_whitespace().collect();
    if t.first() != Some(&"info") {
        return None;
    }
    let (mut depth, mut multipv, mut score, mut nodes, mut pv) = (None, 1, None, 0, Vec::new());
    let mut i = 1;
    while i < t.len() {
        match t[i] {
            "depth" => depth = t.get(i + 1)?.parse().ok(),
            "multipv" => multipv = t.get(i + 1)?.parse().ok()?,
            "nodes" => nodes = t.get(i + 1)?.parse().ok()?,
            "score" => {
                let value: i32 = t.get(i + 2)?.parse().ok()?;
                score = match *t.get(i + 1)? {
                    "cp" => Some(Score::Cp(value)),
                    "mate" => Some(Score::Mate(value)),
                    _ => None,
                };
            }
            "pv" => {
                pv = t[i + 1..].iter().map(|s| s.to_string()).collect();
                break;
            }
            _ => {}
        }
        i += 1;
    }
    Some(Info { depth: depth?, multipv, score: score?, nodes, pv })
}

type Check = Result<String, String>;

fn es(e: EngineError) -> String {
    e.to_string()
}

fn start(path: &Path) -> Result<UciEngine, String> {
    UciEngine::start(path).map_err(|e| format!("o motor não iniciou: {e}"))
}

fn board_from(fen: Option<&str>) -> Board {
    fen.map_or_else(Board::default, |f| f.parse().expect("FEN de teste válido"))
}

fn set_position(e: &mut UciEngine, fen: Option<&str>) -> Result<(), String> {
    let cmd = fen.map_or("position startpos".to_string(), |f| format!("position fen {f}"));
    e.send(&cmd).map_err(es)
}

/// Toca a linha de análise no tabuleiro do juiz; falha no primeiro lance ilegal.
fn walk_pv(board: &Board, pv: &[String]) -> Result<Board, String> {
    let mut b = board.clone();
    for (i, text) in pv.iter().enumerate() {
        let mv = judge_move(&b, text).map_err(|why| format!("lance {} da PV ({text}) é inválido: {why}", i + 1))?;
        b.play(mv);
    }
    Ok(b)
}

fn bestmove_of(lines: &[String]) -> Result<String, String> {
    let line = lines.iter().rev().find(|l| l.starts_with("bestmove")).ok_or("sem bestmove")?;
    Ok(line.split_whitespace().nth(1).unwrap_or("").to_string())
}

fn bestmove_count(lines: &[String]) -> usize {
    lines.iter().filter(|l| l.starts_with("bestmove")).count()
}

/// Para a busca e devolve (linhas recebidas até o bestmove, tempo de resposta).
fn stop_and_wait(e: &mut UciEngine) -> Result<(Vec<String>, Duration), String> {
    let t0 = Instant::now();
    e.send("stop").map_err(es)?;
    let mut lines = e.read_until("bestmove", Duration::from_secs(3)).map_err(es)?;
    let latency = t0.elapsed();
    // Ouve mais um instante: um segundo bestmove (duplicado ou atrasado) tem que aparecer aqui.
    lines.extend(e.collect_for(Duration::from_millis(80)));
    Ok((lines, latency))
}

fn infos_of(lines: &[String]) -> Vec<Info> {
    lines.iter().filter_map(|l| parse_info(l)).collect()
}

// ---------------------------------------------------------------------------
// Cenários da busca contínua
// ---------------------------------------------------------------------------

fn infinite_then_stop(path: &Path) -> Check {
    let mut e = start(path)?;
    set_position(&mut e, None)?;
    e.send("go infinite").map_err(es)?;
    let mut lines = e.collect_for(Duration::from_millis(600));
    if bestmove_count(&lines) > 0 {
        return Err("respondeu bestmove sozinho, antes do stop".into());
    }
    let before_stop = infos_of(&lines).len();
    if before_stop < 3 {
        return Err(format!("só {before_stop} linhas info em 600 ms (esperava ao menos 3)"));
    }

    let (rest, latency) = stop_and_wait(&mut e)?;
    lines.extend(rest);
    if latency > STOP_LATENCY_MAX {
        return Err(format!("stop levou {latency:?} para responder (limite {STOP_LATENCY_MAX:?})"));
    }
    if bestmove_count(&lines) != 1 {
        return Err(format!("{} linhas bestmove (esperava 1)", bestmove_count(&lines)));
    }

    let infos = infos_of(&lines);
    let start_board = Board::default();
    for pair in infos.windows(2) {
        if pair[1].depth <= pair[0].depth || pair[1].nodes < pair[0].nodes {
            return Err(format!("profundidade/nós não crescem: {:?} -> {:?}", pair[0].depth, pair[1].depth));
        }
    }
    for info in &infos {
        walk_pv(&start_board, &info.pv).map_err(|w| format!("profundidade {}: {w}", info.depth))?;
    }
    let best = bestmove_of(&lines)?;
    judge_move(&start_board, &best).map_err(|w| format!("bestmove {best}: {w}"))?;
    let last = infos.last().ok_or("nenhuma linha info")?;
    if last.pv.first() != Some(&best) {
        return Err(format!("bestmove {best} difere do primeiro lance da última PV ({:?})", last.pv.first()));
    }
    Ok(format!("{} linhas info, profundidade {}, stop respondeu em {:.1} ms", infos.len(), last.depth, latency.as_secs_f64() * 1e3))
}

fn isready_while_searching(path: &Path) -> Check {
    let mut e = start(path)?;
    set_position(&mut e, None)?;
    e.send("go infinite").map_err(es)?;
    sleep(Duration::from_millis(200));
    let t0 = Instant::now();
    e.send("isready").map_err(es)?;
    e.read_until("readyok", Duration::from_secs(2)).map_err(es)?;
    let latency = t0.elapsed();
    stop_and_wait(&mut e)?;
    if latency > ISREADY_LATENCY_MAX {
        return Err(format!("isready levou {latency:?} com a busca rodando (limite {ISREADY_LATENCY_MAX:?})"));
    }
    Ok(format!("readyok em {:.1} ms durante a busca", latency.as_secs_f64() * 1e3))
}

fn mate_waits_for_stop(path: &Path) -> Check {
    let mut e = start(path)?;
    set_position(&mut e, Some(MATE_IN_1))?;
    e.send("go infinite").map_err(es)?;
    let mut lines = e.collect_for(Duration::from_millis(500));
    if bestmove_count(&lines) > 0 {
        return Err("achou o mate e respondeu bestmove sem esperar o stop".into());
    }
    let (rest, _) = stop_and_wait(&mut e)?;
    lines.extend(rest);
    let board = board_from(Some(MATE_IN_1));
    let mate = infos_of(&lines)
        .into_iter()
        .find(|i| i.score == Score::Mate(1))
        .ok_or("nenhuma linha com 'score mate 1'")?;
    let after = walk_pv(&board, &mate.pv)?;
    if after.status() != GameStatus::Won {
        return Err(format!("a PV {:?} não termina em xeque-mate", mate.pv));
    }
    let best = bestmove_of(&lines)?;
    if best != "a1a8" {
        return Err(format!("bestmove {best}, esperava a1a8"));
    }
    Ok("mate em 1 achado, PV termina em xeque-mate, bestmove só depois do stop".into())
}

fn movetime_ends_by_itself(path: &Path) -> Check {
    let mut e = start(path)?;
    set_position(&mut e, None)?;
    let t0 = Instant::now();
    e.send("go movetime 300").map_err(es)?;
    let lines = e.read_until("bestmove", Duration::from_secs(2)).map_err(es)?;
    let took = t0.elapsed();
    if took > Duration::from_millis(450) {
        return Err(format!("go movetime 300 levou {took:?}"));
    }
    let best = bestmove_of(&lines)?;
    judge_move(&Board::default(), &best).map_err(|w| format!("bestmove {best}: {w}"))?;
    Ok(format!("terminou sozinho em {:.0} ms", took.as_secs_f64() * 1e3))
}

fn sequential_searches(path: &Path) -> Check {
    let mut e = start(path)?;
    let mut board = Board::default();
    let mut moves: Vec<String> = Vec::new();
    for depth in [3, 5, 4, 6, 2] {
        let pos = if moves.is_empty() { "position startpos".to_string() } else { format!("position startpos moves {}", moves.join(" ")) };
        e.send(&pos).map_err(es)?;
        e.send(&format!("go depth {depth}")).map_err(es)?;
        let lines = e.read_until("bestmove", Duration::from_secs(5)).map_err(es)?;
        let best = bestmove_of(&lines)?;
        let mv = judge_move(&board, &best).map_err(|w| format!("depth {depth}: bestmove {best}: {w}"))?;
        if !infos_of(&lines).iter().any(|i| i.depth as usize == depth) {
            return Err(format!("go depth {depth} não imprimiu a profundidade {depth}"));
        }
        moves.push(best);
        board.play(mv);
    }
    Ok("5 buscas seguidas (depth 3,5,4,6,2), todos os lances legais".into())
}

/// Muitos ciclos "position, go infinite, stop" com tempos aleatórios, incluindo
/// "stop" colado no "go" (o caso de corrida). Cada ciclo precisa produzir exatamente
/// um bestmove, legal, e nada de resposta atrasada de uma busca anterior.
fn stop_cycles(path: &Path, cycles: usize) -> Check {
    let mut e = start(path)?;
    let mut rng = Rng(12345);
    let mut immediate = 0;
    for cycle in 0..cycles {
        let mut board = Board::default();
        let mut moves: Vec<String> = Vec::new();
        for _ in 0..(rng.next() % 12) {
            let legal = legal_moves(&board);
            if legal.is_empty() || board.status() != GameStatus::Ongoing {
                break;
            }
            let mv = legal[(rng.next() % legal.len() as u64) as usize];
            moves.push(cozy_chess::util::display_uci_move(&board, mv).to_string());
            board.play(mv);
        }
        let legal_count = legal_moves(&board).len();
        let pos = if moves.is_empty() { "position startpos".to_string() } else { format!("position startpos moves {}", moves.join(" ")) };

        let fail = |what: String| format!("ciclo {cycle} (posição {pos}): {what}");
        e.send(&pos).map_err(es)?;
        let wait_ms = if cycle % 4 == 0 { 0 } else { rng.next() % 40 };
        if wait_ms == 0 {
            // "go" e "stop" na mesma escrita: o stop chega antes de a thread de busca começar.
            e.send("go infinite\nstop").map_err(es)?;
            immediate += 1;
        } else {
            e.send("go infinite").map_err(es)?;
            sleep(Duration::from_millis(wait_ms));
            e.send("stop").map_err(es)?;
        }
        let lines = e.read_until("bestmove", Duration::from_secs(3)).map_err(|err| fail(err.to_string()))?;
        let best = bestmove_of(&lines)?;
        if legal_count == 0 {
            if best != "0000" {
                return Err(fail(format!("sem lances legais, mas respondeu {best}")));
            }
        } else {
            judge_move(&board, &best).map_err(|w| fail(format!("bestmove {best}: {w}")))?;
        }
        for info in infos_of(&lines) {
            walk_pv(&board, &info.pv).map_err(|w| fail(format!("PV ilegal: {w}")))?;
        }
        // Sincroniza: qualquer bestmove atrasado ou duplicado apareceria antes do readyok.
        e.send("isready").map_err(es)?;
        let sync = e.read_until("readyok", Duration::from_secs(2)).map_err(es)?;
        if bestmove_count(&sync) > 0 {
            return Err(fail("bestmove extra depois do primeiro".into()));
        }
    }
    let late = e.collect_for(Duration::from_millis(200));
    if bestmove_count(&late) > 0 {
        return Err("bestmove atrasado depois do último ciclo".into());
    }
    Ok(format!("{cycles} ciclos ({immediate} com stop colado no go): 1 bestmove legal por go, nenhum sobrando"))
}

fn quit_during_search(path: &Path) -> Check {
    let mut e = start(path)?;
    set_position(&mut e, None)?;
    e.send("go infinite").map_err(es)?;
    sleep(Duration::from_millis(200));
    let t0 = Instant::now();
    e.send("quit").map_err(es)?;
    if !e.wait_exit(Duration::from_secs(1)) {
        return Err("o motor não encerrou em 1 s depois do quit com a busca rodando".into());
    }
    Ok(format!("encerrou em {:.0} ms", t0.elapsed().as_secs_f64() * 1e3))
}

// ---------------------------------------------------------------------------
// Cenários do MultiPV
// ---------------------------------------------------------------------------

/// `go depth N` com MultiPV = `n`; confere as linhas da última profundidade.
fn multipv_lines(path: &Path, fen: Option<&str>, n: usize, depth: u32) -> Check {
    let mut e = start(path)?;
    e.send(&format!("setoption name MultiPV value {n}")).map_err(es)?;
    set_position(&mut e, fen)?;
    e.send(&format!("go depth {depth}")).map_err(es)?;
    let lines = e.read_until("bestmove", Duration::from_secs(60)).map_err(es)?;
    let board = board_from(fen);
    let legal = legal_moves(&board).len();
    let expected = n.min(legal);

    let infos = infos_of(&lines);
    let last_depth = infos.iter().map(|i| i.depth).max().ok_or("nenhuma linha info")?;
    let mut finals: Vec<&Info> = infos.iter().filter(|i| i.depth == last_depth).collect();
    finals.sort_by_key(|i| i.multipv);
    // Com uma só linha, achar um mate encerra a busca antes da profundidade pedida. Só isso justifica parar antes.
    let early_mate = finals.first().is_some_and(|i| matches!(i.score, Score::Mate(_)));
    if last_depth != depth && !(last_depth < depth && early_mate && expected == 1) {
        return Err(format!("profundidade final {last_depth}, esperava {depth}"));
    }
    if finals.len() != expected {
        return Err(format!("{} linhas na profundidade {last_depth}, esperava min({n}, {legal} lances) = {expected}", finals.len()));
    }
    for (k, info) in finals.iter().enumerate() {
        if info.multipv as usize != k + 1 {
            return Err(format!("numeração multipv {:?}, esperava 1..={expected}", finals.iter().map(|i| i.multipv).collect::<Vec<_>>()));
        }
        walk_pv(&board, &info.pv).map_err(|w| format!("multipv {}: {w}", info.multipv))?;
    }
    let mut firsts: Vec<&String> = finals.iter().map(|i| &i.pv[0]).collect();
    firsts.sort();
    firsts.dedup();
    if firsts.len() != finals.len() {
        return Err("duas linhas começam com o mesmo lance".into());
    }
    let rank = |s: Score| match s {
        Score::Cp(c) => c as i64,
        Score::Mate(m) if m > 0 => 100_000 - m as i64,
        Score::Mate(m) => -100_000 - m as i64,
    };
    for pair in finals.windows(2) {
        if rank(pair[1].score) > rank(pair[0].score) {
            return Err(format!("pontuação sobe da linha {} para a {}", pair[0].multipv, pair[1].multipv));
        }
    }
    let best = bestmove_of(&lines)?;
    if Some(&best) != finals[0].pv.first() {
        return Err(format!("bestmove {best} difere da linha 1 ({:?})", finals[0].pv.first()));
    }
    Ok(format!("{} linhas distintas e legais na profundidade {last_depth}, bestmove = linha 1", finals.len()))
}

fn multipv_then_back_to_one(path: &Path) -> Check {
    let mut e = start(path)?;
    for (n, expected) in [(3usize, 3usize), (1, 1), (2, 2)] {
        e.send(&format!("setoption name multipv value {n}")).map_err(es)?; // nome sem diferenciar maiúsculas
        e.send("position startpos").map_err(es)?;
        e.send("go depth 4").map_err(es)?;
        let lines = e.read_until("bestmove", Duration::from_secs(10)).map_err(es)?;
        let count = infos_of(&lines).iter().filter(|i| i.depth == 4).count();
        if count != expected {
            return Err(format!("MultiPV {n}: {count} linhas na profundidade 4, esperava {expected}"));
        }
    }
    Ok("MultiPV 3, depois 1, depois 2 (nome da opção sem diferenciar maiúsculas)".into())
}

fn multipv_infinite_stop(path: &Path) -> Check {
    let mut e = start(path)?;
    e.send("setoption name MultiPV value 3").map_err(es)?;
    set_position(&mut e, Some(KIWIPETE))?;
    e.send("go infinite").map_err(es)?;
    let mut lines = e.collect_for(Duration::from_millis(800));
    let (rest, latency) = stop_and_wait(&mut e)?;
    lines.extend(rest);
    if latency > STOP_LATENCY_MAX {
        return Err(format!("stop com MultiPV 3 levou {latency:?}"));
    }
    let board = board_from(Some(KIWIPETE));
    let infos = infos_of(&lines);
    for i in &infos {
        walk_pv(&board, &i.pv).map_err(|w| format!("multipv {} depth {}: {w}", i.multipv, i.depth))?;
    }
    // Cada profundidade impressa tem que vir completa: 3 linhas, nunca pela metade.
    let mut depths: Vec<u32> = infos.iter().map(|i| i.depth).collect();
    depths.dedup();
    for d in &depths {
        let n = infos.iter().filter(|i| i.depth == *d).count();
        if n != 3 {
            return Err(format!("profundidade {d} saiu com {n} linhas (esperava 3 completas)"));
        }
    }
    let best = bestmove_of(&lines)?;
    judge_move(&board, &best).map_err(|w| format!("bestmove {best}: {w}"))?;
    Ok(format!("{} profundidades completas com 3 linhas, stop em {:.1} ms", depths.len(), latency.as_secs_f64() * 1e3))
}

pub fn run(args: &[String]) -> ExitCode {
    let mut engine: Option<PathBuf> = None;
    let mut cycles = 100usize;
    let mut only: Option<String> = None;
    let mut it = args.iter();
    while let Some(flag) = it.next() {
        match flag.as_str() {
            "--engine" => engine = it.next().map(PathBuf::from),
            "--cycles" => cycles = it.next().and_then(|v| v.parse().ok()).unwrap_or(cycles),
            "--only" => only = it.next().cloned(),
            "--help" | "-h" => {
                println!("Uso: chess-tools check-analysis --engine CAMINHO [--cycles N] [--only TEXTO]");
                return ExitCode::SUCCESS;
            }
            other => {
                eprintln!("opção desconhecida: {other}\nUso: chess-tools check-analysis --engine CAMINHO [--cycles N] [--only TEXTO]");
                return ExitCode::from(2);
            }
        }
    }
    let Some(engine) = engine.and_then(|p| std::fs::canonicalize(p).ok()) else {
        eprintln!("Uso: chess-tools check-analysis --engine CAMINHO [--cycles N] [--only TEXTO]");
        return ExitCode::from(2);
    };

    // Confere que a posição de "um lance só" é mesmo assim, para o teste não mentir.
    assert_eq!(legal_moves(&board_from(Some(ONE_LEGAL_MOVE))).len(), 1, "ONE_LEGAL_MOVE precisa ter 1 lance legal");

    type Scenario<'a> = (&'a str, Box<dyn Fn(&Path) -> Check + 'a>);
    let scenarios: Vec<Scenario> = vec![
        ("go infinite + stop", Box::new(infinite_then_stop)),
        ("isready durante a busca", Box::new(isready_while_searching)),
        ("mate achado: espera o stop", Box::new(mate_waits_for_stop)),
        ("go movetime termina sozinho", Box::new(movetime_ends_by_itself)),
        ("buscas seguidas com depth", Box::new(sequential_searches)),
        ("ciclos go/stop (corrida)", Box::new(move |p| stop_cycles(p, cycles))),
        ("quit com a busca rodando", Box::new(quit_during_search)),
        ("MultiPV 4 (Kiwipete)", Box::new(|p| multipv_lines(p, Some(KIWIPETE), 4, 5))),
        ("MultiPV 3 (posição inicial)", Box::new(|p| multipv_lines(p, None, 3, 6))),
        ("MultiPV 5 com 1 lance legal", Box::new(|p| multipv_lines(p, Some(ONE_LEGAL_MOVE), 5, 4))),
        ("MultiPV 3, 1, 2 na mesma sessão", Box::new(multipv_then_back_to_one)),
        ("MultiPV 3 + go infinite + stop", Box::new(multipv_infinite_stop)),
    ];

    let mut failed = 0;
    for (name, scenario) in &scenarios {
        if only.as_ref().is_some_and(|t| !name.contains(t.as_str())) {
            continue;
        }
        match scenario(&engine) {
            Ok(detail) => println!("OK    {name}: {detail}"),
            Err(why) => {
                println!("ERRO  {name}: {why}");
                failed += 1;
            }
        }
    }
    println!("{failed} falha(s).");
    if failed == 0 { ExitCode::SUCCESS } else { ExitCode::from(1) }
}
