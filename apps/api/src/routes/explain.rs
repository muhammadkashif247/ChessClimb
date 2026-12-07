use axum::{
    extract::{Path, State},
    http::StatusCode,
    Json,
};
use serde_json::{json, Value};
use uuid::Uuid;

use crate::{auth::AuthUser, coach::explain, error::AppError, state::AppState};

/// `POST /v1/games/{id}/explain/{ply}`: the user's move at `ply`, explained from stored facts.
pub async fn explain(
    State(state): State<AppState>,
    auth: AuthUser,
    Path((id, ply)): Path<(String, i32)>,
) -> Result<Json<Value>, AppError> {
    let not_found = || AppError::api(StatusCode::NOT_FOUND, "not_found", "Move not found.");
    let game_id = Uuid::parse_str(&id).map_err(|_| not_found())?;
    let explained = explain::explain(&state, auth.id, game_id, ply).await?.ok_or_else(not_found)?;
    Ok(Json(json!({"explanation": explained.explanation, "source": explained.source})))
}
