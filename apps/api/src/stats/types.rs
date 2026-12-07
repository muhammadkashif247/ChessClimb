use std::collections::BTreeMap;

use serde::Serialize;

/// Win / loss / draw counts.
#[derive(Debug, Clone, Copy, Default, Serialize, PartialEq)]
pub struct Record {
    pub win: usize,
    pub loss: usize,
    pub draw: usize,
}

#[derive(Debug, Serialize, PartialEq)]
pub struct ClassStats {
    pub games: usize,
    #[serde(flatten)]
    pub record: Record,
    pub current: i32,
    pub best: i32,
}

#[derive(Debug, Serialize, PartialEq)]
pub struct RatingPoint {
    pub t: String,
    pub r: i32,
}

#[derive(Debug, Serialize, PartialEq)]
pub struct OpeningStat {
    pub name: String,
    pub color: String,
    pub games: usize,
    #[serde(flatten)]
    pub record: Record,
}

#[derive(Debug, Default, Serialize, PartialEq)]
pub struct ByColor {
    pub white: Record,
    pub black: Record,
}

#[derive(Debug, Serialize, PartialEq)]
pub struct AfterLoss {
    pub games: usize,
    pub win_rate: Option<f64>,
}

#[derive(Debug, Serialize, PartialEq)]
pub struct PerDay {
    pub avg: f64,
    pub max: usize,
}

/// Contract shape of `profiles.all_games` (spec 02).
#[derive(Debug, Serialize, PartialEq)]
pub struct AllGames {
    pub games_total: usize,
    pub by_time_class: BTreeMap<String, ClassStats>,
    pub rating_history: BTreeMap<String, Vec<RatingPoint>>,
    pub openings: Vec<OpeningStat>,
    pub by_color: ByColor,
    pub loss_methods: BTreeMap<String, usize>,
    pub resign_move_median: Option<i64>,
    pub loss_clock_left_median_s: Option<i64>,
    pub after_loss_10min: AfterLoss,
    pub games_per_day: PerDay,
}
