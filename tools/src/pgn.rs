//! Escreve as partidas em PGN, para reproduzir e revisar lance a lance.

use cozy_chess::util::{display_san_move, parse_uci_move};
use cozy_chess::Board;

use crate::game::{GameReport, Winner};

pub struct PgnGame<'a> {
    pub round: usize,
    pub white: &'a str,
    pub black: &'a str,
    pub report: &'a GameReport,
    /// Pares extras de cabeçalho (controle de tempo, semente, opções dos motores).
    pub extra: Vec<(String, String)>,
}

fn tag(name: &str, value: &str) -> String {
    let escaped = value.replace('\\', "\\\\").replace('"', "\\\"");
    format!("[{name} \"{escaped}\"]\n")
}

pub fn result_token(w: Winner) -> &'static str {
    match w {
        Winner::White => "1-0",
        Winner::Black => "0-1",
        Winner::Draw => "1/2-1/2",
    }
}

/// Lances em notação algébrica (SAN) com os números, refazendo a partida no tabuleiro do juiz.
fn movetext(report: &GameReport) -> String {
    let mut board = Board::default();
    let mut words: Vec<String> = Vec::new();
    for (i, text) in report.moves.iter().enumerate() {
        let Ok(mv) = parse_uci_move(&board, text) else { break };
        if i % 2 == 0 {
            words.push(format!("{}.", i / 2 + 1));
        }
        words.push(display_san_move(&board, mv).to_string());
        board.play(mv);
    }
    words.push(result_token(report.winner).to_string());

    // Quebra de linha em 80 colunas, como é costume em PGN.
    let mut out = String::new();
    let mut line_len = 0;
    for w in words {
        if line_len + w.len() + 1 > 80 && line_len > 0 {
            out.push('\n');
            line_len = 0;
        } else if line_len > 0 {
            out.push(' ');
            line_len += 1;
        }
        line_len += w.len();
        out.push_str(&w);
    }
    out.push('\n');
    out
}

pub fn render(g: &PgnGame) -> String {
    let mut s = String::new();
    s += &tag("Event", "chess-tools play");
    s += &tag("Site", "?");
    s += &tag("Date", "????.??.??");
    s += &tag("Round", &g.round.to_string());
    s += &tag("White", g.white);
    s += &tag("Black", g.black);
    s += &tag("Result", result_token(g.report.winner));
    s += &tag("Termination", g.report.reason.label());
    for (k, v) in &g.extra {
        s += &tag(k, v);
    }
    s.push('\n');
    s += &movetext(g.report);
    s.push('\n');
    s
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::game::Reason;

    fn report(moves: &[&str], winner: Winner, reason: Reason) -> GameReport {
        GameReport { winner, reason, moves: moves.iter().map(|m| m.to_string()).collect(), detail: String::new(), min_clock_us: 0 }
    }

    #[test]
    fn scholars_mate_in_san_with_headers() {
        let r = report(&["e2e4", "e7e5", "d1h5", "b8c6", "f1c4", "g8f6", "h5f7"], Winner::White, Reason::Checkmate);
        let text = render(&PgnGame {
            round: 3,
            white: "A",
            black: "B \"x\"",
            report: &r,
            extra: vec![("Seed".into(), "7".into())],
        });
        assert!(text.contains("[Round \"3\"]\n[White \"A\"]\n[Black \"B \\\"x\\\"\"]"), "{text}");
        assert!(text.contains("[Result \"1-0\"]") && text.contains("[Termination \"xeque-mate\"]") && text.contains("[Seed \"7\"]"));
        assert!(text.contains("1. e4 e5 2. Qh5 Nc6 3. Bc4 Nf6 4. Qxf7# 1-0"), "{text}");
    }

    #[test]
    fn castling_in_san_and_line_wrapping() {
        // O roque curto aparece como O-O em SAN, e nenhuma linha passa de 80 colunas.
        let r = report(
            &["e2e4", "e7e5", "g1f3", "b8c6", "f1c4", "g8f6", "e1g1", "f6e4", "d2d3", "e4f6", "c4f7", "e8f7", "f3g5", "f7g8"],
            Winner::Draw,
            Reason::MaxPlies,
        );
        let text = render(&PgnGame { round: 1, white: "A", black: "B", report: &r, extra: vec![] });
        assert!(text.contains("O-O"), "{text}");
        assert!(text.trim_end().ends_with("1/2-1/2"));
        assert!(text.lines().all(|l| l.len() <= 80), "linha longa demais:\n{text}");
    }
}
