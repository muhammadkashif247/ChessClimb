//! `GET /v1/progress` (spec 11): trends, streak, XP, lifetime totals and what is due. Each part is a few
//! aggregate queries, so the response stays cheap.
mod streak;
mod trends;
mod xp;

use anyhow::Result;
use chrono::{DateTime, Utc};
use serde::Serialize;
use sqlx::PgPool;
use uuid::Uuid;

use crate::puzzles::select;

pub use streak::Streak;
pub use trends::Trends;
pub use xp::Xp;

#[derive(Debug, Serialize)]
pub struct Progress {
    pub analysed_games: i64,
    pub trends: Option<Trends>,
    pub streak: Streak,
    pub xp: Xp,
    pub since_start: SinceStart,
    pub mistakes_due: i64,
    pub last_active_at: Option<DateTime<Utc>>,
}

/// Lifetime totals.
#[derive(Debug, Serialize)]
pub struct SinceStart {
    pub puzzles_solved: i64,
    pub lessons_done: i64,
    pub scenarios_passed: i64,
    pub games_analysed: i64,
}

pub async fn build(db: &PgPool, user_id: Uuid, now: DateTime<Utc>) -> Result<Progress> {
    let analysed_games = trends::analysed_games(db, user_id).await?;
    let trends = trends::build(db, user_id, analysed_games).await?;
    let (weeks, last_active_at) = streak::load(db, user_id).await?;
    let today = now.date_naive();
    let active_today = last_active_at.is_some_and(|t| t.date_naive() == today);
    let streak = streak::compute(&weeks, today, active_today);
    let counts = xp::counts(db, user_id).await?;
    // Same predicate and window as the own puzzles `/puzzles/next` serves (spec 16 §1.1).
    let mistakes_due = select::own_due_count(db, user_id, now).await?;
    Ok(Progress {
        analysed_games,
        trends,
        streak,
        xp: xp::level(xp::total(&counts)),
        since_start: SinceStart {
            puzzles_solved: counts.puzzles_solved,
            lessons_done: counts.lessons_done,
            scenarios_passed: counts.scenarios_passed,
            games_analysed: counts.games_analysed,
        },
        mistakes_due,
        last_active_at,
    })
}
