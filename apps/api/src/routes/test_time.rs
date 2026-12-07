//! Test-only: moves this user's spaced-repetition items into the past so e2e tests can see them due.
//! Mounted only when `APP_ENV=test`.
use axum::{extract::State, http::StatusCode, Json};
use serde::Deserialize;

use crate::{auth::AuthUser, error::AppError, state::AppState};

const MAX_DAYS: i32 = 3650;

#[derive(Debug, Deserialize)]
pub struct TimeTravel {
    pub days: i32,
}

/// `POST /v1/__test/time-travel {days}`: shifts `srs_items.due_at` back by `days`.
pub async fn travel(
    State(state): State<AppState>,
    auth: AuthUser,
    Json(body): Json<TimeTravel>,
) -> Result<StatusCode, AppError> {
    if !(0..=MAX_DAYS).contains(&body.days) {
        return Err(AppError::api(StatusCode::BAD_REQUEST, "invalid_days", "days must be 0 to 3650."));
    }
    sqlx::query("update srs_items set due_at = due_at - make_interval(days => $2) where user_id = $1")
        .bind(auth.id)
        .bind(body.days)
        .execute(&state.db)
        .await?;
    Ok(StatusCode::NO_CONTENT)
}
