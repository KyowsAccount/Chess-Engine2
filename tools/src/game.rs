//! Uma partida entre dois motores UCI, com juiz independente.
//!
//! O juiz (a crate `cozy-chess`) decide se cada lance é legal e quando a
//! partida acabou. O motor testado nunca é usado para julgar a si mesmo.

use std::time::{Duration, Instant};

use cozy_chess::util::{display_uci_move, parse_uci_move};
use cozy_chess::{Board, Color, GameStatus, Move, Piece};

use crate::uci_engine::{EngineError, UciEngine};

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct TimeControl {
    pub base_ms: i64,
    pub inc_ms: i64,
}

impl TimeControl {
    /// Formato "BASE+INC" em milissegundos, por exemplo "1000+20" (o "+INC" é opcional).
    pub fn parse(s: &str) -> Result<Self, String> {
        let (base, inc) = s.split_once('+').unwrap_or((s, "0"));
        let num = |t: &str| t.trim().parse::<i64>().map_err(|_| format!("tempo inválido: {s:?}"));
        let tc = TimeControl { base_ms: num(base)?, inc_ms: num(inc)? };
        if tc.base_ms <= 0 || tc.inc_ms < 0 {
            return Err(format!("tempo inválido: {s:?}"));
        }
        Ok(tc)
    }
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash, PartialOrd, Ord)]
pub enum Reason {
    Checkmate,
    Stalemate,
    FiftyMoves,
    Repetition,
    InsufficientMaterial,
    MaxPlies,
    IllegalMove,
    TimeLoss,
    EngineFailure,
}

impl Reason {
    pub fn label(self) -> &'static str {
        match self {
            Reason::Checkmate => "xeque-mate",
            Reason::Stalemate => "afogamento",
            Reason::FiftyMoves => "regra dos 50 lances",
            Reason::Repetition => "tripla repetição",
            Reason::InsufficientMaterial => "material insuficiente",
            Reason::MaxPlies => "limite de lances",
            Reason::IllegalMove => "LANCE ILEGAL",
            Reason::TimeLoss => "ESTOURO DE TEMPO",
            Reason::EngineFailure => "FALHA DO MOTOR",
        }
    }

    /// Falhas do motor (não do jogo): qualquer uma reprova a meta 2.
    pub fn is_fault(self) -> bool {
        matches!(self, Reason::IllegalMove | Reason::TimeLoss | Reason::EngineFailure)
    }
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Winner {
    White,
    Black,
    Draw,
}

pub struct GameConfig {
    pub tc: TimeControl,
    pub max_plies: usize,
    pub random_plies: usize,
    pub seed: u64,
}

pub struct GameReport {
    pub winner: Winner,
    pub reason: Reason,
    /// Lances em notação UCI, desde a posição inicial (inclui os da abertura aleatória).
    pub moves: Vec<String>,
    pub detail: String,
    /// Menor tempo (em microssegundos) que sobrou no relógio de qualquer lado,
    /// logo depois de um lance e antes de somar o incremento.
    pub min_clock_us: i64,
}

/// Gerador pseudoaleatório SplitMix64 (algoritmo de domínio público). Basta
/// para sortear lances de abertura de forma reproduzível a partir da semente.
pub struct Rng(pub u64);

impl Rng {
    pub fn next(&mut self) -> u64 {
        self.0 = self.0.wrapping_add(0x9E37_79B9_7F4A_7C15);
        let mut z = self.0;
        z = (z ^ (z >> 30)).wrapping_mul(0xBF58_476D_1CE4_E5B9);
        z = (z ^ (z >> 27)).wrapping_mul(0x94D0_49BB_1331_11EB);
        z ^ (z >> 31)
    }
}

pub fn legal_moves(board: &Board) -> Vec<Move> {
    let mut moves = Vec::new();
    board.generate_moves(|piece_moves| {
        moves.extend(piece_moves);
        false
    });
    moves
}

fn has_legal_move(board: &Board) -> bool {
    board.generate_moves(|_| true)
}

fn insufficient_material(board: &Board) -> bool {
    let heavy = board.pieces(Piece::Pawn) | board.pieces(Piece::Rook) | board.pieces(Piece::Queen);
    let minors = board.pieces(Piece::Knight) | board.pieces(Piece::Bishop);
    heavy.is_empty() && minors.len() <= 1
}

/// A partida já terminou nesta posição? `history` inclui a posição atual.
pub fn game_over(board: &Board, history: &[Board], plies: usize, max_plies: usize) -> Option<(Winner, Reason)> {
    match board.status() {
        GameStatus::Won => {
            // Quem joga está em mate: ganha o outro lado.
            let winner = if board.side_to_move() == Color::White { Winner::Black } else { Winner::White };
            return Some((winner, Reason::Checkmate));
        }
        GameStatus::Drawn => {
            let reason = if has_legal_move(board) { Reason::FiftyMoves } else { Reason::Stalemate };
            return Some((Winner::Draw, reason));
        }
        GameStatus::Ongoing => {}
    }
    if insufficient_material(board) {
        return Some((Winner::Draw, Reason::InsufficientMaterial));
    }
    if history.iter().filter(|b| b.same_position(board)).count() >= 3 {
        return Some((Winner::Draw, Reason::Repetition));
    }
    if plies >= max_plies {
        return Some((Winner::Draw, Reason::MaxPlies));
    }
    None
}

/// Converte o lance do motor em um lance legal do juiz, ou diz por que não é.
pub fn judge_move(board: &Board, text: &str) -> Result<Move, String> {
    let mv = parse_uci_move(board, text).map_err(|e| format!("não é um lance UCI ({e})"))?;
    // Internamente o roque é "rei captura a própria torre" (notação do Chess960).
    // `parse_uci_move` converte o roque UCI padrão (e1g1) para essa forma. Se o
    // texto já veio nessa forma (e1h1), o motor não está falando UCI padrão.
    let raw: Move = text.parse().map_err(|_| "não é um lance UCI".to_string())?;
    if mv == raw && board.color_on(mv.to) == Some(board.side_to_move()) {
        return Err("rei sobre a própria torre não é um lance UCI válido (roque é e1g1)".to_string());
    }
    let mut copy = board.clone();
    copy.try_play(mv).map_err(|_| "lance ilegal nesta posição".to_string())?;
    Ok(mv)
}

fn fault(loser: Color, reason: Reason, moves: Vec<String>, detail: String, min_clock_us: i64) -> GameReport {
    let winner = if loser == Color::White { Winner::Black } else { Winner::White };
    GameReport { winner, reason, moves, detail, min_clock_us }
}

fn position_command(moves: &[String]) -> String {
    if moves.is_empty() {
        "position startpos".to_string()
    } else {
        format!("position startpos moves {}", moves.join(" "))
    }
}

pub fn play_game(white: &mut UciEngine, black: &mut UciEngine, cfg: &GameConfig) -> GameReport {
    let mut board = Board::default();
    let mut history = vec![board.clone()];
    let mut moves: Vec<String> = Vec::new();
    // Relógios em microssegundos. Em milissegundos inteiros, cada lance seria
    // cobrado até 1 ms a menos do que levou, e em partidas longas isso soma
    // dezenas de milissegundos que o motor não tinha.
    let mut clocks = [cfg.tc.base_ms * 1000, cfg.tc.base_ms * 1000];
    let inc_us = cfg.tc.inc_ms * 1000;
    let mut min_clock_us = i64::MAX;
    let mut rng = Rng(cfg.seed);

    // Abertura aleatória (e reproduzível) para as partidas não saírem todas iguais.
    for _ in 0..cfg.random_plies {
        let legal = legal_moves(&board);
        if legal.is_empty() {
            break;
        }
        let mv = legal[(rng.next() % legal.len() as u64) as usize];
        moves.push(display_uci_move(&board, mv).to_string());
        board.play(mv);
        history.push(board.clone());
        if board.status() != GameStatus::Ongoing {
            break;
        }
    }

    let mut engines = [white, black];
    for (i, e) in engines.iter_mut().enumerate() {
        let ready = e.send("ucinewgame").and_then(|_| e.sync());
        if let Err(err) = ready {
            let color = if i == 0 { Color::White } else { Color::Black };
            return fault(color, Reason::EngineFailure, moves, format!("{}: {err}", e.name), min_clock_us);
        }
    }

    loop {
        if let Some((winner, reason)) = game_over(&board, &history, moves.len(), cfg.max_plies) {
            let detail = String::new();
            return GameReport { winner, reason, moves, detail, min_clock_us };
        }

        let side = board.side_to_move();
        let idx = if side == Color::White { 0 } else { 1 };
        let engine = &mut engines[idx];
        let name = engine.name.clone();

        // O motor nunca recebe mais tempo do que tem: milissegundos arredondados para baixo.
        let go = format!(
            "go wtime {} btime {} winc {} binc {}",
            clocks[0].max(0) / 1000, clocks[1].max(0) / 1000, cfg.tc.inc_ms, cfg.tc.inc_ms
        );
        // O cronômetro começa antes de mandar a posição: tudo que o motor leva conta.
        let started = Instant::now();
        let sent = engine.send(&position_command(&moves)).and_then(|_| engine.send(&go));
        if let Err(err) = sent {
            return fault(side, Reason::EngineFailure, moves, format!("{name}: {err}"), min_clock_us);
        }

        // Prazo de espera = relógio + 1 s de folga. Estourar o relógio sem passar
        // da folga é "estouro de tempo"; passar da folga é motor travado.
        let wait = Duration::from_micros(clocks[idx].max(0) as u64 + 1_000_000);
        let reply = engine.read_until("bestmove", wait);
        let elapsed_us = started.elapsed().as_micros() as i64;

        let line = match reply {
            Ok(lines) => lines.last().cloned().unwrap_or_default(),
            Err(EngineError::Timeout) => {
                let detail = format!(
                    "{name}: sem bestmove depois de {} ms (relógio {} ms)",
                    elapsed_us / 1000, clocks[idx] / 1000
                );
                return fault(side, Reason::TimeLoss, moves, detail, min_clock_us);
            }
            Err(err) => return fault(side, Reason::EngineFailure, moves, format!("{name}: {err}"), min_clock_us),
        };

        clocks[idx] -= elapsed_us;
        min_clock_us = min_clock_us.min(clocks[idx]);
        if clocks[idx] < 0 {
            let detail = format!(
                "{name}: levou {:.1} ms e o relógio estourou em {:.1} ms",
                elapsed_us as f64 / 1000.0, -clocks[idx] as f64 / 1000.0
            );
            return fault(side, Reason::TimeLoss, moves, detail, min_clock_us);
        }
        clocks[idx] += inc_us;

        let text = line.split_whitespace().nth(1).unwrap_or("").to_string();
        match judge_move(&board, &text) {
            Ok(mv) => {
                moves.push(display_uci_move(&board, mv).to_string());
                board.play(mv);
                history.push(board.clone());
            }
            Err(why) => {
                let detail = format!("{name} jogou {text:?} ({why}) na posição {board}");
                return fault(side, Reason::IllegalMove, moves, detail, min_clock_us);
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn board(fen: &str) -> Board {
        fen.parse().expect("FEN de teste válido")
    }

    fn over(fen: &str) -> Option<(Winner, Reason)> {
        let b = board(fen);
        game_over(&b, std::slice::from_ref(&b), 0, 1000)
    }

    #[test]
    fn mate_stalemate_material_and_fifty_moves() {
        assert_eq!(over("R5k1/5ppp/8/8/8/8/5PPP/6K1 b - - 0 1"), Some((Winner::White, Reason::Checkmate)));
        assert_eq!(over("7k/5Q2/6K1/8/8/8/8/8 b - - 0 1"), Some((Winner::Draw, Reason::Stalemate)));
        assert_eq!(over("8/8/8/4k3/8/8/3K4/8 w - - 0 1"), Some((Winner::Draw, Reason::InsufficientMaterial)));
        assert_eq!(over("8/8/8/4k3/8/8/3K4/R7 w - - 100 80"), Some((Winner::Draw, Reason::FiftyMoves)));
        assert_eq!(over("8/8/8/4k3/8/8/3K4/R7 w - - 99 80"), None);
        assert_eq!(over("rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1"), None);
    }

    #[test]
    fn threefold_repetition_is_detected_on_the_third_occurrence() {
        let mut b = Board::default();
        let mut history = vec![b.clone()];
        let shuffle = ["g1f3", "g8f6", "f3g1", "f6g8"];
        for (i, text) in shuffle.iter().cycle().take(8).enumerate() {
            let mv = parse_uci_move(&b, text).unwrap();
            b.play(mv);
            history.push(b.clone());
            let over = game_over(&b, &history, i + 1, 1000);
            // A posição inicial volta no lance 4 (2ª vez) e no lance 8 (3ª vez).
            if i == 7 {
                assert_eq!(over, Some((Winner::Draw, Reason::Repetition)));
            } else {
                assert_eq!(over, None, "não deveria acabar no meio-lance {}", i + 1);
            }
        }
    }

    #[test]
    fn judge_accepts_legal_and_rejects_illegal_moves() {
        let b = Board::default();
        assert!(judge_move(&b, "e2e4").is_ok());
        assert!(judge_move(&b, "e2e5").is_err()); // peão não salta 3 casas
        assert!(judge_move(&b, "e7e5").is_err()); // peça do adversário
        assert!(judge_move(&b, "0000").is_err()); // "sem lance" com lances disponíveis
        assert!(judge_move(&b, "").is_err());
    }

    #[test]
    fn castling_uses_standard_uci_notation_only() {
        let b = board("r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1");
        assert!(judge_move(&b, "e1g1").is_ok());
        assert!(judge_move(&b, "e1c1").is_ok());
        assert!(judge_move(&b, "e1h1").is_err(), "rei x torre própria não é UCI padrão");
        assert!(judge_move(&b, "e1a1").is_err());
    }

    #[test]
    fn castling_through_check_is_rejected() {
        // Torre preta em f8 ataca f1: o rei não pode passar por lá.
        let b = board("5rk1/8/8/8/8/8/8/4K2R w K - 0 1");
        assert!(judge_move(&b, "e1g1").is_err());
    }

    #[test]
    fn promotion_must_name_the_piece() {
        let b = board("8/P6k/8/8/8/8/8/K7 w - - 0 1");
        assert!(judge_move(&b, "a7a8q").is_ok());
        assert!(judge_move(&b, "a7a8n").is_ok());
        assert!(judge_move(&b, "a7a8").is_err());
    }

    #[test]
    fn time_control_parsing() {
        assert_eq!(TimeControl::parse("1000+20"), Ok(TimeControl { base_ms: 1000, inc_ms: 20 }));
        assert_eq!(TimeControl::parse("300"), Ok(TimeControl { base_ms: 300, inc_ms: 0 }));
        assert!(TimeControl::parse("abc").is_err());
        assert!(TimeControl::parse("0+10").is_err());
    }
}
