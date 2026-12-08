//! Puzzle attempts: the attempt row, the user's Elo update and SRS for failed or due puzzles.
//! A single attempt is stamped now. An offline batch keeps the client time and applies only the rows
//! it actually inserts, so replaying the same items never moves the rating twice.
use std::collections::HashSet;

use anyhow::Result;
use axum::http::StatusCode;
use chrono::{DateTime, Duration, Utc};
use serde::{Deserialize, Serialize};
use sqlx::{PgConnection, PgPool};
use uuid::Uuid;

use super::{elo, srs};
use crate::error::AppError;

/// Offline attempts are stamped no earlier than this many days ago.
const MAX_BACKDATE_DAYS: i64 = 30;
/// Solve time is clamped to 0..=this many ms (10 minutes).
const MAX_MS: i32 = 600_000;
/// Most attempts a user may store in any 24 hours (Neon free tier is small).
const DAILY_CAP: i64 = 2000;

/// Contract response of `POST /puzzles/{id}/attempt`.
#[derive(Debug, Serialize)]
pub struct Attempt {
    pub puzzle_rating: f32,
    pub delta: f32,
}

/// One item of `POST /puzzles/attempts/bulk`.
#[derive(Debug, Deserialize)]
pub struct BulkItem {
    pub puzzle_id: String,
    pub solved: bool,
    pub ms: i32,
    pub at: DateTime<Utc>,
}

/// One attempt to apply, borrowed from the request.
struct Submission<'a> {
    puzzle_id: &'a str,
    solved: bool,
    ms: i32,
}

/// Records one attempt stamped now. `None` when the puzzle is not visible to the user. 429 once the user
/// has reached the daily cap.
pub async fn submit(
    db: &PgPool,
    user_id: Uuid,
    puzzle_id: &str,
    solved: bool,
    ms: i32,
) -> Result<Option<Attempt>, AppError> {
    let mut tx = db.begin().await?;
    check_daily_cap(&mut tx, user_id, 1).await?;
    let sub = Submission { puzzle_id, solved, ms };
    let result = apply(&mut tx, user_id, &sub, None).await?;
    tx.commit().await?;
    Ok(result)
}

/// Applies a batch of offline attempts in order, in one transaction. Each item's time is clamped to the
/// last 30 days; items repeated within the batch or already stored (same puzzle and time) are ignored.
/// Puzzles the user cannot see are skipped. Every item counts toward the daily cap, even a skipped one.
/// Returns the user's puzzle rating afterwards.
pub async fn submit_many(db: &PgPool, user_id: Uuid, items: &[BulkItem]) -> Result<f32, AppError> {
    let now = Utc::now();
    let earliest = now - Duration::days(MAX_BACKDATE_DAYS);
    let mut seen = HashSet::new();
    let mut tx = db.begin().await?;
    check_daily_cap(&mut tx, user_id, items.len() as i64).await?;
    for item in items {
        let at = item.at.clamp(earliest, now);
        if !seen.insert((item.puzzle_id.as_str(), at)) {
            continue;
        }
        let sub = Submission {
            puzzle_id: &item.puzzle_id,
            solved: item.solved,
            ms: item.ms,
        };
        apply(&mut tx, user_id, &sub, Some(at)).await?;
    }
    let rating = sqlx::query_scalar("select puzzle_rating from users where id = $1")
        .bind(user_id)
        .fetch_one(&mut *tx)
        .await?;
    tx.commit().await?;
    Ok(rating)
}

/// 429 when `incoming` more attempts would take the user past the daily cap. Counts the stored attempts of
/// the last 24 hours, so it runs before any insert in the same transaction.
async fn check_daily_cap(conn: &mut PgConnection, user_id: Uuid, incoming: i64) -> Result<(), AppError> {
    let existing: i64 = sqlx::query_scalar(
        "select count(*) from puzzle_attempts where user_id = $1 and created_at > now() - interval '24 hours'",
    )
    .bind(user_id)
    .fetch_one(&mut *conn)
    .await?;
    if over_daily_cap(existing, incoming) {
        return Err(AppError::api(
            StatusCode::TOO_MANY_REQUESTS,
            "rate_limited",
            "Daily puzzle attempt limit reached, try again tomorrow.",
        ));
    }
    Ok(())
}

/// True when storing `incoming` more attempts would exceed the daily cap.
pub fn over_daily_cap(existing: i64, incoming: i64) -> bool {
    existing + incoming > DAILY_CAP
}

/// Clamps a solve time to 0..=10 minutes.
pub fn clamp_ms(ms: i32) -> i32 {
    ms.clamp(0, MAX_MS)
}

/// Inserts one attempt, then applies Elo and SRS. `None` when the puzzle is not visible to the user, or
/// when an attempt at `created_at` already exists (nothing changes then). `created_at: None` means now.
async fn apply(
    conn: &mut PgConnection,
    user_id: Uuid,
    sub: &Submission<'_>,
    created_at: Option<DateTime<Utc>>,
) -> Result<Option<Attempt>> {
    let visible: Option<(i32,)> = sqlx::query_as(
        "select rating from puzzles where id = $1 and (source = 'lichess' or user_id = $2)",
    )
    .bind(sub.puzzle_id)
    .bind(user_id)
    .fetch_optional(&mut *conn)
    .await?;
    let Some((puzzle_rating,)) = visible else {
        return Ok(None);
    };
    let before: f32 = sqlx::query_scalar("select puzzle_rating from users where id = $1 for update")
        .bind(user_id)
        .fetch_one(&mut *conn)
        .await?;
    let after = elo::after(f64::from(before), f64::from(puzzle_rating), sub.solved) as f32;
    let inserted: Option<DateTime<Utc>> = sqlx::query_scalar(
        "insert into puzzle_attempts (user_id, puzzle_id, solved, ms, rating_before, rating_after, created_at) \
         values ($1, $2, $3, $4, $5, $6, coalesce($7, now())) on conflict do nothing returning created_at",
    )
    .bind(user_id)
    .bind(sub.puzzle_id)
    .bind(sub.solved)
    .bind(clamp_ms(sub.ms))
    .bind(before)
    .bind(after)
    .bind(created_at)
    .fetch_optional(&mut *conn)
    .await?;
    if inserted.is_none() {
        return Ok(None);
    }
    sqlx::query("update users set puzzle_rating = $2 where id = $1")
        .bind(user_id)
        .bind(after)
        .execute(&mut *conn)
        .await?;
    // A solve only touches the SRS queue when the puzzle is already in it; a failure always enters it.
    let queued: bool = sqlx::query_scalar(
        "select exists(select 1 from srs_items where user_id = $1 and kind = 'puzzle' and item_id = $2)",
    )
    .bind(user_id)
    .bind(sub.puzzle_id)
    .fetch_one(&mut *conn)
    .await?;
    if queued || !sub.solved {
        srs::record(conn, user_id, "puzzle", sub.puzzle_id, sub.solved).await?;
    }
    Ok(Some(Attempt {
        puzzle_rating: after,
        delta: after - before,
    }))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn solve_time_is_clamped_to_ten_minutes() {
        assert_eq!(clamp_ms(-5), 0);
        assert_eq!(clamp_ms(4_000), 4_000);
        assert_eq!(clamp_ms(i32::MAX), 600_000);
    }

    #[test]
    fn daily_cap_counts_incoming_items() {
        assert!(!over_daily_cap(1999, 1));
        assert!(over_daily_cap(2000, 1));
        assert!(!over_daily_cap(1800, 200));
        assert!(over_daily_cap(1801, 200));
    }
}
