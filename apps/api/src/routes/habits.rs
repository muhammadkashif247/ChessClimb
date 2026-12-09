use axum::{extract::State, Json};

use crate::{auth::AuthUser, error::AppError, habits::{self, Habits}, state::AppState};

/// `GET /v1/habits`
pub async fn get(State(state): State<AppState>, auth: AuthUser) -> Result<Json<Habits>, AppError> {
    Ok(Json(habits::get(&state.db, auth.id).await?))
}
