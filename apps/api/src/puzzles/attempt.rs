//! Puzzle attempts: the attempt row, the user's Elo update and SRS for failed or due puzzles.
//! A single attempt is stamped now. An offline batch keeps the client time and applies only the rows
//! it actually inserts, so replaying the same items never moves the rating twice.
use std::collections::HashSet;

use anyhow::Result;
use chrono::{DateTime, Duration, Utc};
use serde::{Deserialize, Serialize};
use sqlx::{PgConnection, PgPool};
use uuid::Uuid;

use super::{elo, srs};

/// Offline attempts are stamped no earlier than this many days ago.
const MAX_BACKDATE_DAYS: i64 = 30;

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

/// Records one attempt stamped now. `None` when the puzzle is not visible to the user.
pub async fn submit(db: &PgPool, user_id: Uuid, puzzle_id: &str, solved: bool, ms: i32) -> Result<Option<Attempt>> {
    let mut tx = db.begin().await?;
    let sub = Submission { puzzle_id, solved, ms };
    let result = apply(&mut tx, user_id, &sub, None).await?;
    tx.commit().await?;
    Ok(result)
}

/// Applies a batch of offline attempts in order, in one transaction. Each item's time is clamped to the
/// last 30 days; items repeated within the batch or already stored (same puzzle and time) are ignored.
/// Puzzles the user cannot see are skipped. Returns the user's puzzle rating afterwards.
pub async fn submit_many(db: &PgPool, user_id: Uuid, items: &[BulkItem]) -> Result<f32> {
    let now = Utc::now();
    let earliest = now - Duration::days(MAX_BACKDATE_DAYS);
    let mut seen = HashSet::new();
    let mut tx = db.begin().await?;
    for item in items {
        let at = item.at.clamp(earliest, now);
        if !seen.insert((item.puzzle_id.as_str(), at)) {
            continue;
        }
        let sub = Submission {
            puzzle_id: &item.puzzle_id,
            solved: item.solved,
            ms: item.ms.max(0),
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
    .bind(sub.ms)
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
