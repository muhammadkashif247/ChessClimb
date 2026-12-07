use axum::{extract::State, http::StatusCode, Json};

use crate::{auth::AuthUser, error::AppError, goals::ladder::{self, LadderView}, state::AppState};

/// `GET /v1/ladder`: 404 until the first goals refresh has created the ladder.
pub async fn get(State(state): State<AppState>, auth: AuthUser) -> Result<Json<LadderView>, AppError> {
    let view = ladder::view(&state.db, auth.id).await?.ok_or_else(|| {
        AppError::api(StatusCode::NOT_FOUND, "not_ready", "Your ladder is not ready yet.")
    })?;
    Ok(Json(view))
}
