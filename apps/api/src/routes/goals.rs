use axum::{extract::State, Json};
use chrono::Utc;

use crate::{auth::AuthUser, error::AppError, goals::{store::{self, WeekGoals}, week}, state::AppState};

/// `GET /v1/goals`: this week's goals with progress recomputed now.
pub async fn get(State(state): State<AppState>, auth: AuthUser) -> Result<Json<WeekGoals>, AppError> {
    let week_start = week::week_start(Utc::now().date_naive());
    let goals = store::recompute(&state.db, auth.id, week_start).await?;
    Ok(Json(goals))
}
