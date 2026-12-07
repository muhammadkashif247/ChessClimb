use std::path::Path;

use chrono::NaiveDate;
use serde_json::{json, Value};

use super::week::is_even_iso_week;

/// Written by W3-A. Until it exists, the `repertoire_games` goal is never picked.
const REPERTOIRE_PATH: &str = concat!(env!("CARGO_MANIFEST_DIR"), "/../../data/repertoire.json");

/// A goal chosen for a week, ready to insert.
#[derive(Debug, Clone, PartialEq)]
pub struct NewGoal {
    pub kind: &'static str,
    pub params: Value,
    pub title: String,
    pub target: i32,
}

pub fn repertoire_ready() -> bool {
    Path::new(REPERTOIRE_PATH).exists()
}

/// Habit goal for a weakness key (spec 05). `transfer` maps to piece safety.
pub fn habit_kind(key: &str, repertoire_ready: bool) -> Option<&'static str> {
    match key {
        "piece_safety" | "transfer" => Some("no_hung_piece_games"),
        "time_use" => Some("clock_use_games"),
        "resigning" => Some("no_early_resign"),
        "tactics_vision" => Some("low_blunder_games"),
        "opening" if repertoire_ready => Some("repertoire_games"),
        "conversion" => Some("convert_wins"),
        _ => None,
    }
}

pub fn target(kind: &str) -> i32 {
    match kind {
        "no_hung_piece_games" | "clock_use_games" | "no_early_resign" | "repertoire_games" => 5,
        "low_blunder_games" => 4,
        "convert_wins" | "lessons_completed" => 2,
        "review_losses" | "scenarios_passed" => 3,
        "puzzles_solved" => 50,
        _ => 1,
    }
}

/// 40% of the base time in seconds. `"600"` and `"600+5"` both give 240.
pub fn clock_use_threshold(time_control: &str) -> i64 {
    let base = time_control
        .split('+')
        .next()
        .and_then(|b| b.trim().parse::<i64>().ok())
        .unwrap_or(600);
    base * 40 / 100
}

fn params_for(kind: &str, time_control: &str) -> Value {
    match kind {
        "no_hung_piece_games" => json!({"before_move": 15}),
        "clock_use_games" => json!({"min_seconds_used": clock_use_threshold(time_control)}),
        "no_early_resign" => json!({"min_move": 40}),
        "low_blunder_games" => json!({"max_blunders": 1}),
        "repertoire_games" => json!({"plies": 6}),
        _ => json!({}),
    }
}

fn title(kind: &str, params: &Value, target: i32) -> String {
    match kind {
        "no_hung_piece_games" => format!("Leave no piece hanging before move {} in {target} games", params["before_move"]),
        "clock_use_games" => format!("Use at least {} seconds on each of {target} games", params["min_seconds_used"]),
        "no_early_resign" => format!("Don't resign before move {} in {target} games", params["min_move"]),
        "low_blunder_games" => format!("Play {target} analysed games with at most {} blunder", params["max_blunders"]),
        "repertoire_games" => format!("Stay in your repertoire for the first {} moves in {target} games", params["plies"]),
        "convert_wins" => format!("Win {target} games where you had a big edge"),
        "puzzles_solved" => format!("Solve {target} puzzles"),
        "review_losses" => format!("Review {target} losses"),
        "scenarios_passed" => format!("Pass {target} game scenarios"),
        "lessons_completed" => format!("Complete {target} lessons"),
        other => other.to_string(),
    }
}

fn new_goal(kind: &'static str, time_control: &str) -> NewGoal {
    let params = params_for(kind, time_control);
    let target = target(kind);
    let title = title(kind, &params, target);
    NewGoal { kind, params, title, target }
}

/// Habit kinds for the weakness keys in rank order: deduped, at most two. Keys with no habit (opening
/// without a repertoire) are skipped.
fn habit_kinds(keys: &[&str], repertoire_ready: bool) -> Vec<&'static str> {
    let mut kinds: Vec<&'static str> = Vec::new();
    for kind in keys.iter().filter_map(|key| habit_kind(key, repertoire_ready)) {
        if !kinds.contains(&kind) {
            kinds.push(kind);
        }
    }
    kinds.truncate(2);
    kinds
}

/// This week's goals: two habit goals from the weakness keys (piece safety and time use when there is no
/// profile), plus puzzles, review, and scenarios (even ISO weeks) or lessons (odd weeks).
pub fn pick(top_keys: &[String], week: NaiveDate, time_control: &str, repertoire_ready: bool) -> Vec<NewGoal> {
    let keys: Vec<&str> = top_keys.iter().map(String::as_str).collect();
    let mut kinds = habit_kinds(&keys, repertoire_ready);
    if kinds.is_empty() {
        kinds = habit_kinds(&["piece_safety", "time_use"], repertoire_ready);
    }
    kinds.push("puzzles_solved");
    kinds.push("review_losses");
    kinds.push(if is_even_iso_week(week) { "scenarios_passed" } else { "lessons_completed" });
    kinds.into_iter().map(|kind| new_goal(kind, time_control)).collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    fn d(y: i32, m: u32, day: u32) -> NaiveDate {
        NaiveDate::from_ymd_opt(y, m, day).expect("valid date")
    }

    fn keys(list: &[&str]) -> Vec<String> {
        list.iter().map(|k| k.to_string()).collect()
    }

    fn kinds(goals: &[NewGoal]) -> Vec<&'static str> {
        goals.iter().map(|g| g.kind).collect()
    }

    #[test]
    fn clock_threshold_is_forty_percent_of_base_time() {
        assert_eq!(clock_use_threshold("600"), 240);
        assert_eq!(clock_use_threshold("600+5"), 240);
        assert_eq!(clock_use_threshold("180+2"), 72);
        assert_eq!(clock_use_threshold("1/86400"), 240); // daily: falls back to 10 minutes
    }

    #[test]
    fn transfer_and_piece_safety_map_to_the_same_habit() {
        assert_eq!(habit_kind("transfer", false), Some("no_hung_piece_games"));
        assert_eq!(habit_kind("piece_safety", false), Some("no_hung_piece_games"));
        assert_eq!(habit_kind("opening", false), None);
        assert_eq!(habit_kind("opening", true), Some("repertoire_games"));
    }

    #[test]
    fn picks_habits_for_the_top_two_keys_and_alternates_the_extra_goal() {
        let top = keys(&["piece_safety", "time_use", "resigning"]);
        // 2026-01-05 is ISO week 2 (even): scenarios.
        let even = pick(&top, d(2026, 1, 5), "600+5", false);
        assert_eq!(
            kinds(&even),
            ["no_hung_piece_games", "clock_use_games", "puzzles_solved", "review_losses", "scenarios_passed"]
        );
        // 2026-01-12 is ISO week 3 (odd): lessons.
        let odd = pick(&top, d(2026, 1, 12), "600", false);
        assert_eq!(kinds(&odd).last(), Some(&"lessons_completed"));
    }

    #[test]
    fn no_profile_uses_the_piece_safety_and_time_use_defaults() {
        let goals = pick(&[], d(2026, 1, 5), "600", false);
        assert_eq!(kinds(&goals)[..2], ["no_hung_piece_games", "clock_use_games"]);
        assert_eq!(goals.len(), 5);
    }

    #[test]
    fn duplicate_habits_are_picked_once_and_opening_waits_for_the_repertoire() {
        let goals = pick(&keys(&["transfer", "piece_safety"]), d(2026, 1, 5), "600", false);
        assert_eq!(goals.len(), 4);
        let with_opening = pick(&keys(&["opening", "conversion"]), d(2026, 1, 5), "600", false);
        assert_eq!(kinds(&with_opening)[..1], ["convert_wins"]);
    }

    #[test]
    fn every_weakness_key_maps_before_the_two_habits_are_taken() {
        // Opening has no habit without the repertoire, so the transfer and time-use keys fill the two slots.
        let goals = pick(&keys(&["time_use", "opening", "transfer"]), d(2026, 1, 5), "600", false);
        assert_eq!(kinds(&goals)[..2], ["clock_use_games", "no_hung_piece_games"]);
        assert_eq!(goals.len(), 5);
    }

    #[test]
    fn titles_come_from_templates_with_the_params() {
        let goals = pick(&keys(&["time_use"]), d(2026, 1, 5), "600+5", false);
        assert_eq!(goals[0].title, "Use at least 240 seconds on each of 5 games");
        assert_eq!(goals[0].params, json!({"min_seconds_used": 240}));
        assert_eq!(goals.last().map(|g| g.target), Some(3));
        assert_eq!(goals[1].title, "Solve 50 puzzles");
    }
}
