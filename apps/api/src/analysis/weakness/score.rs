//! Scores weakness keys against the band's benchmarks (spec 02).
use std::collections::BTreeMap;

use serde::Serialize;

use super::{bench::Bench, metrics::Metrics};

/// A weakness key, the metrics that feed it, and the Lichess themes it maps to.
pub struct Key {
    pub name: &'static str,
    pub metrics: &'static [&'static str],
    pub themes: &'static [&'static str],
}

pub const KEYS: &[Key] = &[
    Key {
        name: "piece_safety",
        metrics: &["hung_pieces_per_game", "early_loss_pct"],
        themes: &["hangingPiece", "trappedPiece"],
    },
    Key {
        name: "time_use",
        metrics: &["unused_clock_loss_pct", "avg_seconds_per_move", "fast_blunder_share"],
        themes: &["hangingPiece", "mateIn1"],
    },
    Key {
        name: "resigning",
        metrics: &["early_resign_count"],
        themes: &[],
    },
    Key {
        name: "conversion",
        metrics: &["conversion_rate"],
        themes: &["advantage", "crushing", "endgame"],
    },
    Key {
        name: "opening",
        metrics: &["opening_errors_per_game"],
        themes: &["opening"],
    },
    Key {
        name: "tactics_vision",
        metrics: &["missed_tactics_per_game"],
        themes: &["fork", "pin", "skewer", "discoveredAttack", "mateIn1", "mateIn2"],
    },
    Key {
        name: "transfer",
        metrics: &["puzzle_gap"],
        themes: &["hangingPiece", "mateIn1"],
    },
];

/// A top weakness as the profile stores it.
#[derive(Debug, Clone, Serialize, PartialEq)]
pub struct Top {
    pub key: &'static str,
    pub score: f64,
    pub evidence: String,
}

/// `(value - good) / (bad - good)`, floored at 0 and not capped: how far past `good` towards `bad`
/// (and beyond) the value is. Works for both directions: when `good` is above `bad`, a higher value
/// scores lower. Used for ranking, so keys past `bad` still order by how far out they are.
pub fn raw_score(value: f64, b: Bench) -> f64 {
    if (b.bad - b.good).abs() < f64::EPSILON {
        return 0.0;
    }
    ((value - b.good) / (b.bad - b.good)).max(0.0)
}

/// The keys whose raw score is above 0.3, furthest past the benchmark first, at most three. A key takes
/// the max of its metrics. Ranking uses the uncapped score, so ties at the 1.0 cap do not reorder arbitrarily;
/// the stored `score` is still clamped to [0, 1].
pub fn rank(metrics: &Metrics, bench: &BTreeMap<String, Bench>) -> Vec<Top> {
    let mut tops: Vec<(f64, Top)> = KEYS
        .iter()
        .filter_map(|key| {
            let raw = key
                .metrics
                .iter()
                .filter_map(|name| {
                    let value = metrics.get(*name).copied().flatten()?;
                    let target = *bench.get(*name)?;
                    Some(raw_score(value, target))
                })
                .fold(0.0, f64::max);
            (raw > 0.3).then(|| {
                let score = raw.min(1.0);
                (
                    raw,
                    Top {
                        key: key.name,
                        score: (score * 100.0).round() / 100.0,
                        evidence: evidence(key.name, metrics),
                    },
                )
            })
        })
        .collect();
    tops.sort_by(|a, b| b.0.total_cmp(&a.0));
    tops.into_iter().take(3).map(|(_, top)| top).collect()
}

/// Lichess themes for the top keys, in order, without repeats.
pub fn themes(top: &[Top]) -> Vec<&'static str> {
    let mut out: Vec<&'static str> = Vec::new();
    for t in top {
        let Some(key) = KEYS.iter().find(|k| k.name == t.key) else {
            continue;
        };
        for theme in key.themes {
            if !out.contains(theme) {
                out.push(theme);
            }
        }
    }
    out
}

/// The rating band label: 200-point bands from 400-600 up to 1800-2000, then `2000+`.
pub fn band(rating: Option<i32>) -> String {
    let rating = rating.unwrap_or(400);
    if rating >= 2000 {
        return "2000+".into();
    }
    let low = (rating.max(400) / 200) * 200;
    format!("{low}-{}", low + 200)
}

fn evidence(key: &str, m: &Metrics) -> String {
    let v = |name: &str| m.get(name).copied().flatten().unwrap_or(0.0);
    match key {
        "piece_safety" => format!(
            "{:.1} hung pieces per game; {:.0}% of losses end by move 20",
            v("hung_pieces_per_game"),
            v("early_loss_pct") * 100.0
        ),
        "time_use" => format!(
            "{:.0}% of losses with half the clock unused; {:.0} s per move",
            v("unused_clock_loss_pct") * 100.0,
            v("avg_seconds_per_move")
        ),
        "resigning" => format!("{:.0} resignations in positions that weren't lost", v("early_resign_count")),
        "conversion" => format!("won {:.0}% of games where you were clearly ahead", v("conversion_rate") * 100.0),
        "opening" => format!("{:.1} opening errors per game", v("opening_errors_per_game")),
        "tactics_vision" => format!("{:.1} missed tactics per game", v("missed_tactics_per_game")),
        "transfer" => format!("puzzle rating is {:.0} points above your game rating", v("puzzle_gap")),
        _ => String::new(),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn bench(good: f64, bad: f64) -> Bench {
        Bench { good, bad }
    }

    #[test]
    fn scores_lower_is_better_metrics_linearly() {
        assert_eq!(raw_score(0.3, bench(0.3, 1.2)), 0.0);
        assert!((raw_score(0.75, bench(0.3, 1.2)) - 0.5).abs() < 1e-9);
        assert_eq!(raw_score(0.1, bench(0.3, 1.2)), 0.0);
        assert!((raw_score(5.0, bench(0.3, 1.2)) - 4.7 / 0.9).abs() < 1e-9);
    }

    #[test]
    fn scores_higher_is_better_metrics_with_the_inverse() {
        // Conversion: 0.9 is good, 0.4 is bad.
        assert_eq!(raw_score(0.95, bench(0.9, 0.4)), 0.0);
        assert!((raw_score(0.65, bench(0.9, 0.4)) - 0.5).abs() < 1e-9);
        assert!((raw_score(0.1, bench(0.9, 0.4)) - 1.6).abs() < 1e-9);
    }

    #[test]
    fn band_labels_follow_the_200_point_grid() {
        assert_eq!(band(Some(488)), "400-600");
        assert_eq!(band(Some(350)), "400-600");
        assert_eq!(band(Some(600)), "600-800");
        assert_eq!(band(Some(1316)), "1200-1400");
        assert_eq!(band(Some(1999)), "1800-2000");
        assert_eq!(band(Some(2000)), "2000+");
        assert_eq!(band(None), "400-600");
    }

    #[test]
    fn keys_past_the_benchmark_rank_by_how_far_past_not_by_the_clamped_score() {
        // Both keys are past `bad`, so both store 1.0, but opening is 2.3 bad-widths out and time_use 2.1.
        let metrics: Metrics = [("opening_errors_per_game", Some(2.0)), ("unused_clock_loss_pct", Some(0.8))]
            .into_iter()
            .map(|(k, v)| (k.to_string(), v))
            .collect();
        let bench_map: BTreeMap<String, Bench> = [
            ("opening_errors_per_game", bench(0.3, 1.0)),
            ("unused_clock_loss_pct", bench(0.15, 0.5)),
        ]
        .into_iter()
        .map(|(k, v)| (k.to_string(), v))
        .collect();
        let top = rank(&metrics, &bench_map);
        let keys: Vec<&str> = top.iter().map(|t| t.key).collect();
        assert_eq!(keys, vec!["opening", "time_use"]);
        assert_eq!(top[0].score, 1.0);
        assert_eq!(top[1].score, 1.0);
    }

    #[test]
    fn top_keys_need_a_score_above_point_three_and_keep_three() {
        let metrics: Metrics = [
            ("hung_pieces_per_game", Some(0.9)),
            ("early_loss_pct", Some(0.32)),
            ("unused_clock_loss_pct", Some(0.5)),
            ("avg_seconds_per_move", Some(10.3)),
            ("fast_blunder_share", Some(0.4)),
            ("early_resign_count", Some(12.0)),
            ("conversion_rate", Some(0.9)),
            ("opening_errors_per_game", Some(0.1)),
            ("missed_tactics_per_game", Some(0.1)),
            ("puzzle_gap", Some(828.0)),
        ]
        .into_iter()
        .map(|(k, v)| (k.to_string(), v))
        .collect();
        let bench_map: BTreeMap<String, Bench> = [
            ("hung_pieces_per_game", bench(0.3, 1.2)),
            ("early_loss_pct", bench(0.15, 0.45)),
            ("unused_clock_loss_pct", bench(0.15, 0.5)),
            ("avg_seconds_per_move", bench(25.0, 8.0)),
            ("fast_blunder_share", bench(0.2, 0.5)),
            ("early_resign_count", bench(3.0, 15.0)),
            ("conversion_rate", bench(0.7, 0.4)),
            ("opening_errors_per_game", bench(0.3, 1.0)),
            ("missed_tactics_per_game", bench(0.4, 1.2)),
            ("puzzle_gap", bench(150.0, 500.0)),
        ]
        .into_iter()
        .map(|(k, v)| (k.to_string(), v))
        .collect();
        // Raw scores: transfer 1.94 (gap 828), time_use 1.0 (unused clock), resigning 0.75,
        // piece_safety 0.67 (cut off by the top three), conversion/opening/tactics 0.
        // Stored scores are capped at 1.0.
        let top = rank(&metrics, &bench_map);
        let keys: Vec<&str> = top.iter().map(|t| t.key).collect();
        assert_eq!(keys, vec!["transfer", "time_use", "resigning"]);
        assert_eq!(top[0].score, 1.0);
        assert_eq!(top[1].score, 1.0);
        assert_eq!(top[2].score, 0.75);
        assert!(top[1].evidence.starts_with("50% of losses"));
        assert_eq!(themes(&top), vec!["hangingPiece", "mateIn1"]);
    }
}
