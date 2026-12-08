use crate::analysis::eval_type::Eval;

/// Move quality, from the size of the win-chance drop (spec 02).
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Label {
    Best,
    Good,
    Inaccuracy,
    Mistake,
    Blunder,
}

impl Label {
    pub fn as_str(self) -> &'static str {
        match self {
            Self::Best => "best",
            Self::Good => "good",
            Self::Inaccuracy => "inaccuracy",
            Self::Mistake => "mistake",
            Self::Blunder => "blunder",
        }
    }

    pub fn is_error(self) -> bool {
        matches!(self, Self::Mistake | Self::Blunder)
    }
}

/// Win chance (0..=100) for the side to move. Mate `0` means the side to move is checkmated.
pub fn win_percent(eval: &Eval) -> f64 {
    match (eval.mate, eval.cp) {
        (Some(mate), _) if mate > 0 => 100.0,
        (Some(_), _) => 0.0,
        (None, Some(cp)) => 50.0 + 50.0 * (2.0 / (1.0 + (-0.00368208 * f64::from(cp)).exp()) - 1.0),
        (None, None) => 50.0,
    }
}

/// Labels a move by how much win chance it lost. `played_best` is true when it is the engine's move.
pub fn classify(drop: f64, played_best: bool) -> Label {
    if drop >= 15.0 {
        Label::Blunder
    } else if drop >= 10.0 {
        Label::Mistake
    } else if drop >= 5.0 {
        Label::Inaccuracy
    } else if played_best {
        Label::Best
    } else {
        Label::Good
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn cp(v: i32) -> Eval {
        Eval {
            best_uci: String::new(),
            cp: Some(v),
            mate: None,
            pv_uci: vec![],
        }
    }

    fn mate(v: i32) -> Eval {
        Eval {
            best_uci: String::new(),
            cp: None,
            mate: Some(v),
            pv_uci: vec![],
        }
    }

    #[test]
    fn even_position_is_fifty_percent() {
        assert!((win_percent(&cp(0)) - 50.0).abs() < 1e-9);
    }

    #[test]
    fn win_percent_follows_the_lichess_curve() {
        // +100 cp is about 59%, -100 cp about 41%; the curve is symmetric around 50.
        assert!((win_percent(&cp(100)) - 59.1).abs() < 0.2);
        assert!((win_percent(&cp(-100)) + win_percent(&cp(100)) - 100.0).abs() < 1e-9);
    }

    #[test]
    fn mate_scores_are_decided() {
        assert_eq!(win_percent(&mate(3)), 100.0);
        assert_eq!(win_percent(&mate(-1)), 0.0);
        assert_eq!(win_percent(&mate(0)), 0.0);
    }

    #[test]
    fn labels_use_the_drop_thresholds() {
        assert_eq!(classify(15.0, false), Label::Blunder);
        assert_eq!(classify(10.0, false), Label::Mistake);
        assert_eq!(classify(5.0, false), Label::Inaccuracy);
        assert_eq!(classify(4.9, true), Label::Best);
        assert_eq!(classify(4.9, false), Label::Good);
    }
}
