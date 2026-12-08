use std::collections::BTreeMap;

use chrono::Duration;

use super::{input::StatGame, types::{AfterLoss, PerDay}};

/// Median of a list; the mean of the two middle values for an even count.
pub fn median(mut values: Vec<f64>) -> Option<f64> {
    if values.is_empty() {
        return None;
    }
    values.sort_by(|a, b| a.total_cmp(b));
    let n = values.len();
    Some(if n % 2 == 1 {
        values[n / 2]
    } else {
        (values[n / 2 - 1] + values[n / 2]) / 2.0
    })
}

/// Full-move number at which the user lost by resignation (median).
pub fn resign_move_median(games: &[StatGame]) -> Option<i64> {
    let moves = games
        .iter()
        .filter(|g| g.result == "loss" && g.my_result_code == "resigned")
        .map(|g| f64::from((g.ply_count + 1) / 2))
        .collect();
    median(moves).map(|m| m.round() as i64)
}

/// Seconds left on the user's clock at the end of lost games (median).
pub fn loss_clock_left_median_s(games: &[StatGame]) -> Option<i64> {
    let clocks = games
        .iter()
        .filter(|g| g.result == "loss")
        .filter_map(|g| g.my_clocks.as_ref()?.last().map(|c| f64::from(*c)))
        .collect();
    median(clocks).map(|s| s.round() as i64)
}

/// Games started within 10 minutes after a loss (the next game, end to end) and their win rate.
pub fn after_loss_10min(games: &[StatGame]) -> AfterLoss {
    let window = Duration::minutes(10);
    let (mut count, mut wins) = (0usize, 0usize);
    for pair in games.windows(2) {
        let gap = pair[1].end_time - pair[0].end_time;
        if pair[0].result == "loss" && gap <= window {
            count += 1;
            if pair[1].result == "win" {
                wins += 1;
            }
        }
    }
    AfterLoss {
        games: count,
        win_rate: (count > 0).then(|| round(wins as f64 / count as f64, 2)),
    }
}

/// Games per UTC day: the average over days that had games, and the busiest day.
pub fn games_per_day(games: &[StatGame]) -> PerDay {
    let mut per_day: BTreeMap<String, usize> = BTreeMap::new();
    for g in games {
        *per_day.entry(g.end_time.date_naive().to_string()).or_insert(0) += 1;
    }
    let max = per_day.values().copied().max().unwrap_or(0);
    let avg = if per_day.is_empty() {
        0.0
    } else {
        round(games.len() as f64 / per_day.len() as f64, 1)
    };
    PerDay { avg, max }
}

fn round(value: f64, places: i32) -> f64 {
    let factor = 10f64.powi(places);
    (value * factor).round() / factor
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn median_handles_odd_and_even() {
        assert_eq!(median(vec![3.0, 1.0, 2.0]), Some(2.0));
        assert_eq!(median(vec![4.0, 1.0, 2.0, 3.0]), Some(2.5));
        assert_eq!(median(vec![]), None);
    }
}
