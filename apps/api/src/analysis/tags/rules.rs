//! Tag rules that need only numbers and labels (spec 02). Board-based checks live in `piece` and `tactical`.
use crate::analysis::win::Label;

/// Missed mate: the user had a mate and the move does not keep one. `mate_after` is from the user's
/// point of view, so `0` means the user just delivered mate and counts as keeping it.
pub fn missed_mate(mate_before: Option<i32>, mate_after: Option<i32>) -> bool {
    mate_before.is_some_and(|m| m > 0) && !mate_after.is_some_and(|m| m >= 0)
}

/// Missed tactic: a large drop from a winning position where the engine's move was a capture or check.
pub fn missed_tactic(drop: f64, win_before: f64, best_is_tactical: bool) -> bool {
    drop >= 15.0 && win_before >= 60.0 && best_is_tactical
}

/// Opening error: a mistake or blunder in the first 15 moves. `ply` is 0-based.
pub fn opening_error(label: Label, ply: usize) -> bool {
    label.is_error() && ply / 2 < 15
}

/// Fast blunder: a blunder played in under 5 seconds.
pub fn fast_blunder(label: Label, time_spent: Option<f32>) -> bool {
    label == Label::Blunder && time_spent.is_some_and(|t| t < 5.0)
}

/// Early resignation: the user lost by resigning while the final position was not clearly lost.
/// `final_cp` and `final_mate` are from the user's point of view.
pub fn early_resign(lost: bool, resigned: bool, final_cp: Option<i32>, final_mate: Option<i32>) -> bool {
    if !(lost && resigned) {
        return false;
    }
    match (final_mate, final_cp) {
        (Some(mate), _) => mate > 0,
        (None, Some(cp)) => cp >= -200,
        (None, None) => false,
    }
}

/// Unused clock: a loss with at least half the base time still on the clock.
pub fn unused_clock_loss(lost: bool, last_clock: Option<f32>, base_seconds: f64) -> bool {
    lost && base_seconds > 0.0 && last_clock.is_some_and(|c| f64::from(c) >= base_seconds / 2.0)
}

/// A conversion chance: the user was 300 cp up or had a mate, before the move.
pub fn conversion_chance(cp_before: Option<i32>, mate_before: Option<i32>) -> bool {
    cp_before.is_some_and(|c| c >= 300) || mate_before.is_some_and(|m| m > 0)
}

/// Early loss: a loss within 40 plies (20 moves).
pub fn early_loss(lost: bool, ply_count: usize) -> bool {
    lost && ply_count <= 40
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn missed_mate_needs_a_mate_before_and_no_mate_after() {
        assert!(missed_mate(Some(2), None));
        assert!(missed_mate(Some(2), Some(-1)));
        assert!(!missed_mate(Some(2), Some(1)));
        assert!(!missed_mate(Some(2), Some(0)), "delivering mate keeps it");
        assert!(!missed_mate(Some(-3), None));
        assert!(!missed_mate(None, None));
    }

    #[test]
    fn missed_tactic_needs_a_big_drop_from_a_good_position() {
        assert!(missed_tactic(15.0, 60.0, true));
        assert!(!missed_tactic(14.9, 80.0, true));
        assert!(!missed_tactic(20.0, 59.0, true));
        assert!(!missed_tactic(20.0, 80.0, false));
    }

    #[test]
    fn opening_error_stops_at_move_fifteen() {
        assert!(opening_error(Label::Mistake, 28)); // move 15, black
        assert!(!opening_error(Label::Blunder, 30)); // move 16
        assert!(!opening_error(Label::Inaccuracy, 4));
    }

    #[test]
    fn fast_blunder_is_a_blunder_under_five_seconds() {
        assert!(fast_blunder(Label::Blunder, Some(4.9)));
        assert!(!fast_blunder(Label::Blunder, Some(5.0)));
        assert!(!fast_blunder(Label::Mistake, Some(1.0)));
        assert!(!fast_blunder(Label::Blunder, None));
    }

    #[test]
    fn early_resign_ignores_hopeless_and_mate_against_positions() {
        assert!(early_resign(true, true, Some(-150), None));
        assert!(early_resign(true, true, None, Some(3)), "winning on resign is still early");
        assert!(!early_resign(true, true, Some(-250), None));
        assert!(!early_resign(true, true, None, Some(-2)));
        assert!(!early_resign(true, false, Some(0), None));
        assert!(!early_resign(false, true, Some(0), None));
    }

    #[test]
    fn unused_clock_loss_needs_half_the_base_time_left() {
        assert!(unused_clock_loss(true, Some(300.0), 600.0));
        assert!(!unused_clock_loss(true, Some(299.0), 600.0));
        assert!(!unused_clock_loss(false, Some(500.0), 600.0));
        assert!(!unused_clock_loss(true, Some(500.0), 0.0), "daily games have no base time");
    }

    #[test]
    fn early_loss_is_within_forty_plies() {
        assert!(early_loss(true, 40));
        assert!(!early_loss(true, 41));
        assert!(!early_loss(false, 10));
    }
}
