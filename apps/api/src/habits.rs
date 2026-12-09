//! The user's top habits (spec 16 §2.4): the game tags that show up most in their newest 100 chess games.
use anyhow::Result;
use serde::Serialize;
use sqlx::PgPool;
use uuid::Uuid;

/// The tags a habit can be, in tie-break order.
pub const TAGS: [&str; 8] = [
    "hung_piece",
    "opening_error",
    "fast_blunder",
    "missed_tactic",
    "missed_mate",
    "failed_conversion",
    "unused_clock_loss",
    "early_resign",
];
const WINDOW: i64 = 100;
const RECENT: i64 = 20;
const TOP: usize = 3;

/// One habit. `recent` and `prior` are shares from 0 to 1 of the newest 20 games and of games 21 to 100.
#[derive(Debug, Clone, Serialize, PartialEq)]
pub struct Habit {
    pub tag: &'static str,
    pub games: i64,
    pub recent: f64,
    pub prior: f64,
    pub practice: &'static str,
}

#[derive(Debug, Serialize, PartialEq)]
pub struct Habits {
    pub items: Vec<Habit>,
}

#[derive(sqlx::FromRow)]
struct Row {
    tag: String,
    games: i64,
    recent_hits: i64,
    prior_hits: i64,
}

/// The web path that practises a habit (spec 16 §2.4).
pub fn practice(tag: &str) -> &'static str {
    match tag {
        "hung_piece" => "/drill",
        "opening_error" => "/openings",
        "missed_tactic" => "/puzzles?theme=tactic",
        "missed_mate" => "/puzzles?theme=mate",
        "failed_conversion" | "early_resign" => "/scenarios",
        _ => "/puzzles",
    }
}

/// The lesson theme (`data/lesson-topics.json`) that teaches a habit.
pub fn lesson_theme(tag: &str) -> &'static str {
    match tag {
        "hung_piece" => "piece_safety",
        "opening_error" => "opening",
        "fast_blunder" | "unused_clock_loss" => "time_use",
        "missed_tactic" | "missed_mate" => "tactics_vision",
        "failed_conversion" => "conversion",
        _ => "resigning",
    }
}

/// The habit as a phrase for "Because you {phrase} in {n} of your last 100 games".
pub fn phrase(tag: &str) -> &'static str {
    match tag {
        "hung_piece" => "hung a piece",
        "opening_error" => "made an opening mistake",
        "fast_blunder" => "blundered fast",
        "missed_tactic" => "missed a tactic",
        "missed_mate" => "missed a mate",
        "failed_conversion" => "failed to convert a winning position",
        "unused_clock_loss" => "lost with time left",
        _ => "resigned too early",
    }
}

/// `GET /v1/habits`: at most 3 habits with `games > 0`, most games first.
pub async fn get(db: &PgPool, user_id: Uuid) -> Result<Habits> {
    let total: i64 = sqlx::query_scalar(
        "select count(*) from (select id from games where user_id = $1 and rules = 'chess' \
         order by end_time desc, id desc limit $2) w",
    )
    .bind(user_id)
    .bind(WINDOW)
    .fetch_one(db)
    .await?;
    let rows = sqlx::query_as::<_, Row>(
        "with recent as (select id, row_number() over (order by end_time desc, id desc) as rn from games \
           where user_id = $1 and rules = 'chess' order by end_time desc, id desc limit $2) \
         select t.tag, count(distinct r.id) as games, \
           count(distinct r.id) filter (where r.rn <= $3) as recent_hits, \
           count(distinct r.id) filter (where r.rn > $3) as prior_hits \
         from recent r join game_tags t on t.game_id = r.id \
         where t.tag = any($4) group by t.tag",
    )
    .bind(user_id)
    .bind(WINDOW)
    .bind(RECENT)
    .bind(TAGS.map(str::to_string).to_vec())
    .fetch_all(db)
    .await?;

    let recent_total = total.min(RECENT);
    let prior_total = (total - RECENT).max(0);
    let share = |hits: i64, of: i64| if of > 0 { hits as f64 / of as f64 } else { 0.0 };
    let mut items: Vec<Habit> = rows
        .into_iter()
        .filter(|r| r.games > 0)
        .filter_map(|r| {
            let tag = TAGS.iter().find(|t| **t == r.tag)?;
            Some(Habit {
                tag,
                games: r.games,
                recent: share(r.recent_hits, recent_total),
                prior: share(r.prior_hits, prior_total),
                practice: practice(tag),
            })
        })
        .collect();
    items.sort_by(|a, b| b.games.cmp(&a.games).then_with(|| tag_order(a.tag).cmp(&tag_order(b.tag))));
    items.truncate(TOP);
    Ok(Habits { items })
}

fn tag_order(tag: &str) -> usize {
    TAGS.iter().position(|t| *t == tag).unwrap_or(usize::MAX)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn every_tag_has_a_practice_path_and_a_lesson_theme() {
        for tag in TAGS {
            assert!(practice(tag).starts_with('/'), "{tag}");
            assert!(!lesson_theme(tag).is_empty(), "{tag}");
            assert!(!phrase(tag).is_empty(), "{tag}");
        }
        assert_eq!(practice("missed_mate"), "/puzzles?theme=mate");
    }
}
