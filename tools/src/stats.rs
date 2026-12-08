//! Placar, diferença de Elo e margem de erro de um confronto entre dois motores.
//!
//! Usa o desvio-padrão trinomial (vitória / empate / derrota por partida) e
//! intervalo de 95%. Limitação conhecida: as partidas pareadas (mesma abertura
//! com as cores trocadas) são correlacionadas, o que este cálculo ignora e torna
//! a margem um pouco otimista. Estatística pentanomial e SPRT ficam para a meta 5.

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub struct Tally {
    pub wins: u32,
    pub draws: u32,
    pub losses: u32,
}

impl Tally {
    pub fn games(&self) -> u32 {
        self.wins + self.draws + self.losses
    }
}

#[derive(Clone, Copy, Debug)]
pub struct Estimate {
    /// Pontos / partidas, de 0 a 1, do ponto de vista do motor 1.
    pub score: f64,
    /// Diferença de Elo do motor 1 sobre o motor 2 e seu intervalo de 95%.
    pub elo: f64,
    pub elo_low: f64,
    pub elo_high: f64,
    /// Probabilidade de o motor 1 ser de fato melhor (empates ignorados).
    pub los: f64,
    /// Placar de 0% ou 100%: o Elo seria infinito, então foi calculado com meia
    /// vitória e meia derrota a mais. O número é só um limite, não uma medida.
    pub bounded: bool,
}

/// Elo correspondente a um placar `s` (0 a 1). Valores extremos são limitados
/// para nunca devolver infinito.
pub fn elo_of_score(s: f64) -> f64 {
    let s = s.clamp(1e-9, 1.0 - 1e-9);
    400.0 * (s / (1.0 - s)).log10()
}

/// Função de erro (Abramowitz e Stegun 7.1.26, erro máximo ~1,5e-7).
fn erf(x: f64) -> f64 {
    let sign = if x < 0.0 { -1.0 } else { 1.0 };
    let x = x.abs();
    let t = 1.0 / (1.0 + 0.327_591_1 * x);
    let poly = t * (0.254_829_592 + t * (-0.284_496_736 + t * (1.421_413_741 + t * (-1.453_152_027 + t * 1.061_405_429))));
    sign * (1.0 - poly * (-x * x).exp())
}

pub fn estimate(t: &Tally) -> Option<Estimate> {
    let games = t.games();
    if games == 0 {
        return None;
    }
    let (mut w, d, mut l, mut n) = (t.wins as f64, t.draws as f64, t.losses as f64, games as f64);
    let raw = (w + d / 2.0) / n;
    let bounded = raw <= 0.0 || raw >= 1.0;
    if bounded {
        w += 0.5;
        l += 0.5;
        n += 1.0;
    }
    let s = (w + d / 2.0) / n;
    let var = (w * (1.0 - s).powi(2) + d * (0.5 - s).powi(2) + l * s * s) / n;
    let se = (var / n).sqrt();

    let decisive = (t.wins + t.losses) as f64;
    let los = if decisive == 0.0 {
        0.5
    } else {
        0.5 * (1.0 + erf((t.wins as f64 - t.losses as f64) / (2.0 * decisive).sqrt()))
    };

    Some(Estimate {
        score: raw,
        elo: elo_of_score(s),
        elo_low: elo_of_score(s - 1.96 * se),
        elo_high: elo_of_score(s + 1.96 * se),
        los,
        bounded,
    })
}

/// Elo para mostrar: valores absurdos (placar quase 0% ou 100%) viram "mais de +1000".
pub fn show_elo(x: f64) -> String {
    if x.abs() < 0.5 {
        "0".to_string()
    } else if x >= 1000.0 {
        ">+1000".to_string()
    } else if x <= -1000.0 {
        "<-1000".to_string()
    } else {
        format!("{x:+.0}")
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    // Valores de referência calculados à parte, em Python (math.erf, math.log10).
    #[allow(clippy::too_many_arguments)] // cada argumento é um valor de referência da tabela de testes
    fn check(w: u32, d: u32, l: u32, score: f64, elo: f64, lo: f64, hi: f64, los: f64, bounded: bool) {
        let e = estimate(&Tally { wins: w, draws: d, losses: l }).unwrap();
        let near = |a: f64, b: f64, tol: f64, what: &str| {
            assert!((a - b).abs() <= tol, "({w},{d},{l}) {what}: obtido {a}, esperado {b}");
        };
        near(e.score, score, 1e-9, "placar");
        near(e.elo, elo, 1e-3, "elo");
        near(e.elo_low, lo, 1e-3, "elo mínimo");
        near(e.elo_high, hi, 1e-3, "elo máximo");
        near(e.los, los, 2e-6, "LOS");
        assert_eq!(e.bounded, bounded, "({w},{d},{l}) bounded");
    }

    #[test]
    fn matches_independent_reference_values() {
        check(30, 40, 30, 0.5, 0.0, -53.1590, 53.1590, 0.5, false);
        check(60, 20, 20, 0.7, 147.1907, 86.2240, 218.2532, 0.999996, false);
        check(75, 0, 25, 0.75, 190.8485, 119.2117, 281.5178, 1.0, false);
        check(5, 3, 12, 0.325, -126.9682, -318.1168, 8.2760, 0.044778, false);
    }

    #[test]
    fn extreme_scores_stay_finite_and_are_marked_bounded() {
        check(10, 0, 0, 1.0, 528.8877, 277.2413, 3600.0, 0.999217, true);
        check(0, 0, 10, 0.0, -528.8877, -3600.0, -277.2413, 0.000783, true);
        let e = estimate(&Tally { wins: 0, draws: 0, losses: 1000 }).unwrap();
        assert!(e.elo.is_finite() && e.elo_low.is_finite() && e.elo_high.is_finite());
    }

    #[test]
    fn all_draws_is_zero_elo_and_not_bounded() {
        check(0, 10, 0, 0.5, 0.0, 0.0, 0.0, 0.5, false);
    }

    #[test]
    fn no_games_has_no_estimate() {
        assert!(estimate(&Tally::default()).is_none());
    }

    #[test]
    fn error_function_matches_reference() {
        for (x, expected) in [(0.5, 0.5204998778), (1.0, 0.8427007929), (2.0, 0.9953222650), (-1.0, -0.8427007929), (0.0, 0.0)] {
            assert!((erf(x) - expected).abs() < 2e-7, "erf({x}) = {} esperado {expected}", erf(x));
        }
    }

    #[test]
    fn display_of_huge_elo() {
        assert_eq!(show_elo(3600.0), ">+1000");
        assert_eq!(show_elo(-3600.0), "<-1000");
        assert_eq!(show_elo(147.19), "+147");
        assert_eq!(show_elo(-0.2), "0");
    }
}
