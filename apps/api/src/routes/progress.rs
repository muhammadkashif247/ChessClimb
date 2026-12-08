use axum::{extract::State, Json};
use chrono::Utc;

use crate::{auth::AuthUser, error::AppError, progress::{self, Progress}, state::AppState};

/// `GET /v1/progress`.
pub async fn get(State(state): State<AppState>, auth: AuthUser) -> Result<Json<Progress>, AppError> {
    let body = progress::build(&state.db, auth.id, Utc::now()).await?;
    Ok(Json(body))
}
