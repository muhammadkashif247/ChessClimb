//! The profile's metrics, computed from the sample (spec 02). Ratios with no denominator are `None`.
use std::collections::{BTreeMap, BTreeSet};

use uuid::Uuid;

use super::sample::Sample;
use crate::analysis::tags::rules::conversion_chance;

pub type Metrics = BTreeMap<String, Option<f64>>;

pub fn compute(s: &Sample, game_rating: Option<i32>, puzzle_rating: f32) -> Metrics {
    let n = s.games.len() as f64;
    let losses = s.games.iter().filter(|g| g.result == "loss").count() as f64;
    let tag = |name: &str| s.tags.iter().filter(|t| t.as_str() == name).count() as f64;
    let blunders = s.moves.iter().filter(|m| m.label == "blunder").count() as f64;
    let mistakes = s.moves.iter().filter(|m| m.label == "mistake").count() as f64;
    let per_game = |count: f64| (n > 0.0).then(|| count / n);
    let ratio = |num: f64, den: f64| (den > 0.0).then(|| num / den);

    let times: Vec<f64> = s.moves.iter().filter_map(|m| m.time_spent.map(f64::from)).collect();
    let chance_games: BTreeSet<Uuid> = s
        .moves
        .iter()
        .filter(|m| conversion_chance(m.cp_before, m.mate_before))
        .map(|m| m.game_id)
        .collect();
    let won_chances = s
        .games
        .iter()
        .filter(|g| g.result == "win" && chance_games.contains(&g.id))
        .count() as f64;

    let mut m = Metrics::new();
    m.insert("blunders_per_game".into(), per_game(blunders));
    m.insert("mistakes_per_game".into(), per_game(mistakes));
    m.insert("hung_pieces_per_game".into(), per_game(tag("hung_piece")));
    m.insert("early_loss_pct".into(), ratio(tag("early_loss"), losses));
    m.insert("opening_errors_per_game".into(), per_game(tag("opening_error")));
    m.insert("fast_blunder_share".into(), ratio(tag("fast_blunder"), blunders));
    m.insert("early_resign_count".into(), (n > 0.0).then(|| tag("early_resign")));
    m.insert(
        "conversion_rate".into(),
        ratio(won_chances, chance_games.len() as f64),
    );
    m.insert("unused_clock_loss_pct".into(), ratio(tag("unused_clock_loss"), losses));
    m.insert(
        "avg_seconds_per_move".into(),
        (!times.is_empty()).then(|| times.iter().sum::<f64>() / times.len() as f64),
    );
    m.insert(
        "puzzle_gap".into(),
        game_rating.map(|r| f64::from(puzzle_rating) - f64::from(r)),
    );
    m.insert(
        "missed_tactics_per_game".into(),
        per_game(tag("missed_tactic") + tag("missed_mate")),
    );
    m
}

#[cfg(test)]
mod tests {
    use super::super::sample::{MoveFact, SampleGame};
    use super::*;

    fn game(id: Uuid, result: &str) -> SampleGame {
        SampleGame {
            id,
            time_class: "rapid".into(),
            result: result.into(),
        }
    }

    #[test]
    fn counts_per_game_and_per_loss() {
        let (a, b) = (Uuid::from_u128(1), Uuid::from_u128(2));
        let sample = Sample {
            games: vec![game(a, "loss"), game(b, "win")],
            tags: ["hung_piece", "hung_piece", "early_loss", "unused_clock_loss", "fast_blunder"]
                .map(str::to_string)
                .to_vec(),
            moves: vec![MoveFact {
                game_id: a,
                label: "blunder".into(),
                time_spent: Some(4.0),
                cp_before: Some(350),
                mate_before: None,
            }],
        };
        let m = compute(&sample, Some(500), 1300.0);
        assert_eq!(m["hung_pieces_per_game"], Some(1.0));
        assert_eq!(m["early_loss_pct"], Some(1.0));
        assert_eq!(m["unused_clock_loss_pct"], Some(1.0));
        assert_eq!(m["fast_blunder_share"], Some(1.0));
        assert_eq!(m["blunders_per_game"], Some(0.5));
        assert_eq!(m["avg_seconds_per_move"], Some(4.0));
        assert_eq!(m["puzzle_gap"], Some(800.0));
        // One game had a 350 cp chance and it was lost, so no conversion.
        assert_eq!(m["conversion_rate"], Some(0.0));
    }

    #[test]
    fn empty_sample_gives_no_ratios() {
        let m = compute(&Sample::default(), None, 1000.0);
        assert_eq!(m["hung_pieces_per_game"], None);
        assert_eq!(m["conversion_rate"], None);
        assert_eq!(m["puzzle_gap"], None);
        assert_eq!(m["early_resign_count"], None);
    }
}
