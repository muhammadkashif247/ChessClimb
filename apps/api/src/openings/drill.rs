//! Opening-line drill (spec 05). Due lines come first, then lines never drilled, then the soonest one.
use anyhow::Result;
use axum::http::StatusCode;
use chrono::{DateTime, Utc};
use serde::Serialize;
use sqlx::PgPool;
use uuid::Uuid;

use super::repertoire::{self, ids_for_band, lookup};
use crate::{error::AppError, puzzles::srs};

/// Contract `GET /openings/drill`. `side` is `white` for the user's own lines, else `black`.
#[derive(Debug, Serialize)]
pub struct DrillLine {
    pub line_id: String,
    pub side: &'static str,
    pub moves_san: Vec<String>,
}

fn not_found() -> AppError {
    AppError::api(StatusCode::NOT_FOUND, "not_found", "Line not found.")
}

/// The next line to drill in the user's band.
pub async fn next(db: &PgPool, user_id: Uuid) -> Result<DrillLine, AppError> {
    let band = repertoire::band_of_user(db, user_id).await?;
    let ids = ids_for_band(band);
    let queue: Vec<(String, DateTime<Utc>)> = sqlx::query_as(
        "select item_id, due_at from srs_items where user_id = $1 and kind = 'opening_line' and item_id like $2",
    )
    .bind(user_id)
    .bind(format!("{band}:%"))
    .fetch_all(db)
    .await?;
    let now = Utc::now();
    let due = queue
        .iter()
        .filter(|(_, at)| *at <= now)
        .min_by_key(|(_, at)| *at)
        .map(|(id, _)| id.clone());
    let fresh = ids.iter().find(|id| !queue.iter().any(|(q, _)| q == *id)).cloned();
    let soonest = queue.iter().min_by_key(|(_, at)| *at).map(|(id, _)| id.clone());
    let id = due.or(fresh).or(soonest).ok_or_else(not_found)?;
    let line = lookup(&id).ok_or_else(not_found)?;
    Ok(DrillLine {
        line_id: id,
        side: if line.tree == "white" { "white" } else { "black" },
        moves_san: line.moves,
    })
}

/// Records a drill result. Returns when the line is next due, or `None` once it is learned.
pub async fn answer(db: &PgPool, user_id: Uuid, line_id: &str, passed: bool) -> Result<Option<DateTime<Utc>>, AppError> {
    if lookup(line_id).is_none() {
        return Err(not_found());
    }
    let mut tx = db.begin().await?;
    let next_due = srs::record(&mut tx, user_id, "opening_line", line_id, passed).await?;
    tx.commit().await?;
    Ok(next_due)
}
