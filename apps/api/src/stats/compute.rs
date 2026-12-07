use std::collections::BTreeMap;

use super::{
    input::StatGame,
    losses,
    types::{AllGames, ByColor, ClassStats, OpeningStat, Record, RatingPoint},
};

const TOP_OPENINGS: usize = 15;
/// The first games of a time class are provisional; `best` skips them.
const PROVISIONAL_GAMES: usize = 20;

/// Computes all-games stats from chess games sorted oldest first. No engine involved.
pub fn compute(games: &[StatGame]) -> AllGames {
    AllGames {
        games_total: games.len(),
        by_time_class: by_time_class(games),
        rating_history: rating_history(games),
        openings: openings(games),
        by_color: by_color(games),
        loss_methods: loss_methods(games),
        resign_move_median: losses::resign_move_median(games),
        loss_clock_left_median_s: losses::loss_clock_left_median_s(games),
        after_loss_10min: losses::after_loss_10min(games),
        games_per_day: losses::games_per_day(games),
    }
}

fn record_of<'a>(games: impl Iterator<Item = &'a StatGame>) -> Record {
    let mut rec = Record::default();
    for g in games {
        match g.result.as_str() {
            "win" => rec.win += 1,
            "loss" => rec.loss += 1,
            _ => rec.draw += 1,
        }
    }
    rec
}

fn by_time_class(games: &[StatGame]) -> BTreeMap<String, ClassStats> {
    let mut classes: BTreeMap<String, Vec<&StatGame>> = BTreeMap::new();
    for g in games {
        classes.entry(g.time_class.clone()).or_default().push(g);
    }
    classes
        .into_iter()
        .map(|(class, list)| {
            let current = list.last().map_or(0, |g| g.my_rating);
            let after_provisional = list.iter().skip(PROVISIONAL_GAMES);
            let best = match after_provisional.clone().map(|g| g.my_rating).max() {
                Some(best) => best,
                None => list.iter().map(|g| g.my_rating).max().unwrap_or(0),
            };
            let stats = ClassStats {
                games: list.len(),
                record: record_of(list.iter().copied()),
                current,
                best,
            };
            (class, stats)
        })
        .collect()
}

/// One point per day: the last game of that day.
fn rating_history(games: &[StatGame]) -> BTreeMap<String, Vec<RatingPoint>> {
    let mut per_class: BTreeMap<String, BTreeMap<String, i32>> = BTreeMap::new();
    for g in games {
        let day = g.end_time.date_naive().to_string();
        per_class
            .entry(g.time_class.clone())
            .or_default()
            .insert(day, g.my_rating);
    }
    per_class
        .into_iter()
        .map(|(class, days)| {
            let points = days.into_iter().map(|(t, r)| RatingPoint { t, r }).collect();
            (class, points)
        })
        .collect()
}

fn openings(games: &[StatGame]) -> Vec<OpeningStat> {
    let mut groups: BTreeMap<(String, String), Vec<&StatGame>> = BTreeMap::new();
    for g in games {
        if let Some(name) = &g.opening {
            groups.entry((name.clone(), g.color.clone())).or_default().push(g);
        }
    }
    let mut out: Vec<OpeningStat> = groups
        .into_iter()
        .map(|((name, color), list)| {
            let record = record_of(list.iter().copied());
            OpeningStat {
                name,
                color,
                games: list.len(),
                record,
            }
        })
        .collect();
    out.sort_by(|a, b| b.games.cmp(&a.games).then_with(|| a.name.cmp(&b.name)));
    out.truncate(TOP_OPENINGS);
    out
}

fn by_color(games: &[StatGame]) -> ByColor {
    ByColor {
        white: record_of(games.iter().filter(|g| g.color == "white")),
        black: record_of(games.iter().filter(|g| g.color == "black")),
    }
}

fn loss_methods(games: &[StatGame]) -> BTreeMap<String, usize> {
    let mut counts = BTreeMap::new();
    for g in games.iter().filter(|g| g.result == "loss") {
        *counts.entry(g.my_result_code.clone()).or_insert(0) += 1;
    }
    counts
}
