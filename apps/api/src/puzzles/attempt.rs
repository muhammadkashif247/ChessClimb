//! Puzzle attempts: the attempt row, the user's Elo update and SRS for failed or due puzzles.
use anyhow::Result;
use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use sqlx::PgPool;
use uuid::Uuid;

use super::{elo, srs};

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

/// Records one attempt. `None` when the puzzle is not visible to the user.
pub async fn submit(
    db: &PgPool,
    user_id: Uuid,
    puzzle_id: &str,
    solved: bool,
    ms: i32,
    at: Option<DateTime<Utc>>,
) -> Result<Option<Attempt>> {
    let mut tx = db.begin().await?;
    let visible: Option<(i32,)> = sqlx::query_as(
        "select rating from puzzles where id = $1 and (source = 'lichess' or user_id = $2)",
    )
    .bind(puzzle_id)
    .bind(user_id)
    .fetch_optional(&mut *tx)
    .await?;
    let Some((puzzle_rating,)) = visible else {
        return Ok(None);
    };
    let before: f32 = sqlx::query_scalar("select puzzle_rating from users where id = $1 for update")
        .bind(user_id)
        .fetch_one(&mut *tx)
        .await?;
    let after = elo::after(f64::from(before), f64::from(puzzle_rating), solved) as f32;
    sqlx::query(
        "insert into puzzle_attempts (user_id, puzzle_id, solved, ms, rating_before, rating_after, created_at) \
         values ($1, $2, $3, $4, $5, $6, coalesce($7, now()))",
    )
    .bind(user_id)
    .bind(puzzle_id)
    .bind(solved)
    .bind(ms)
    .bind(before)
    .bind(after)
    .bind(at)
    .execute(&mut *tx)
    .await?;
    sqlx::query("update users set puzzle_rating = $2 where id = $1")
        .bind(user_id)
        .bind(after)
        .execute(&mut *tx)
        .await?;
    // A solve only touches the SRS queue when the puzzle is already in it; a failure always enters it.
    let queued: bool = sqlx::query_scalar(
        "select exists(select 1 from srs_items where user_id = $1 and kind = 'puzzle' and item_id = $2)",
    )
    .bind(user_id)
    .bind(puzzle_id)
    .fetch_one(&mut *tx)
    .await?;
    if queued || !solved {
        srs::record(&mut tx, user_id, "puzzle", puzzle_id, solved).await?;
    }
    tx.commit().await?;
    Ok(Some(Attempt {
        puzzle_rating: after,
        delta: after - before,
    }))
}

/// Applies a batch of offline attempts in order. Puzzles the user cannot see are skipped. Returns the
/// user's puzzle rating afterwards.
pub async fn submit_many(db: &PgPool, user_id: Uuid, items: &[BulkItem]) -> Result<f32> {
    for item in items {
        submit(db, user_id, &item.puzzle_id, item.solved, item.ms, Some(item.at)).await?;
    }
    let rating = sqlx::query_scalar("select puzzle_rating from users where id = $1")
        .bind(user_id)
        .fetch_one(db)
        .await?;
    Ok(rating)
}
