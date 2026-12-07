//! Puzzle rating: Elo with K = 32 (spec 05). A solve with no mistakes is a win.

const K: f64 = 32.0;

/// Expected score of a user rated `user` against a puzzle rated `puzzle`.
pub fn expected(user: f64, puzzle: f64) -> f64 {
    1.0 / (1.0 + 10f64.powf((puzzle - user) / 400.0))
}

/// The user's rating after one attempt.
pub fn after(user: f64, puzzle: f64, solved: bool) -> f64 {
    let score = if solved { 1.0 } else { 0.0 };
    user + K * (score - expected(user, puzzle))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn equal_ratings_expect_half() {
        assert!((expected(1000.0, 1000.0) - 0.5).abs() < 1e-9);
    }

    #[test]
    fn solving_an_equal_puzzle_gains_16_and_failing_loses_16() {
        assert!((after(1000.0, 1000.0, true) - 1016.0).abs() < 1e-9);
        assert!((after(1000.0, 1000.0, false) - 984.0).abs() < 1e-9);
    }

    #[test]
    fn a_harder_puzzle_pays_more() {
        assert!(after(1000.0, 1400.0, true) - 1000.0 > 16.0);
    }
}
