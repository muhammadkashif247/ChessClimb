//! Scenario rules (spec 05): titles, the engine strength for a ladder target, the user's score for a
//! final position, and the pass rule per objective.

/// User moves per run. The run ends after this many, or at mate or stalemate.
pub const MOVES_LIMIT: i32 = 12;
/// Engine thinking time for each reply.
pub const ENGINE_MOVETIME_MS: u64 = 300;
/// Depth of the final evaluation.
pub const FINAL_DEPTH: u32 = 12;
/// Scenarios kept per user after extraction.
pub const MAX_SCENARIOS: usize = 30;
/// Stand-in centipawn score for a mate. It is far beyond any threshold the pass rules use.
const MATE_SCORE: i32 = 10_000;

/// Scenario themes in display order.
pub const THEMES: [&str; 4] = ["dont_resign", "convert", "opening_trap", "missed_win"];

pub fn title(theme: &str) -> &'static str {
    match theme {
        "dont_resign" => "Don't resign this",
        "convert" => "Convert this advantage",
        "opening_trap" => "Survive the opening trap",
        "missed_win" => "Find the win",
        _ => "Scenario",
    }
}

/// Engine strength for a ladder target: clamp((target - 500) / 100, 0, 20).
pub fn engine_skill(target: i32) -> u8 {
    ((target - 500) / 100).clamp(0, 20) as u8
}

/// The user's score for a position, in centipawns from the user's view. `cp` and `mate` come from the
/// engine's view of the side to move: a mate of 0 means the side to move is checkmated.
pub fn user_score(cp: Option<i32>, mate: Option<i32>, user_to_move: bool) -> i32 {
    let side = match mate {
        Some(m) if m > 0 => MATE_SCORE,
        Some(_) => -MATE_SCORE,
        None => cp.unwrap_or(0),
    };
    if user_to_move {
        side
    } else {
        -side
    }
}

/// Pass rules (spec 05). `drawn` is true for a stalemate or a dead position.
pub fn passes(objective: &str, score: i32, drawn: bool) -> bool {
    match objective {
        "hold" => score >= -150 || drawn,
        "convert" => score >= 300,
        "survive" => score >= -100,
        "win" => score >= 200,
        _ => false,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn skill_follows_the_ladder_target_and_is_clamped() {
        assert_eq!(engine_skill(400), 0);
        assert_eq!(engine_skill(500), 0);
        assert_eq!(engine_skill(600), 1);
        assert_eq!(engine_skill(2000), 15);
        assert_eq!(engine_skill(4000), 20);
    }

    #[test]
    fn hold_passes_at_minus_150_or_a_draw() {
        assert!(passes("hold", -150, false));
        assert!(!passes("hold", -151, false));
        assert!(passes("hold", -400, true));
    }

    #[test]
    fn convert_needs_plus_300_or_a_mate_for_the_user() {
        assert!(passes("convert", 300, false));
        assert!(!passes("convert", 299, false));
        assert!(passes("convert", user_score(None, Some(3), true), false));
        assert!(!passes("convert", user_score(None, Some(3), false), false));
    }

    #[test]
    fn survive_needs_minus_100_and_win_needs_plus_200() {
        assert!(passes("survive", -100, false));
        assert!(!passes("survive", -101, false));
        assert!(passes("win", 200, false));
        assert!(!passes("win", 199, false));
        assert!(passes("win", user_score(None, Some(1), true), false));
    }

    #[test]
    fn a_checkmated_side_to_move_loses_and_the_other_side_wins() {
        // Mate 0 means the side to move is checkmated.
        assert_eq!(user_score(None, Some(0), true), -MATE_SCORE);
        assert_eq!(user_score(None, Some(0), false), MATE_SCORE);
        assert_eq!(user_score(Some(120), None, false), -120);
    }
}
