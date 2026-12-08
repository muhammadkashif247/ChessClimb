use axum::{
    extract::{Path, State},
    http::StatusCode,
    Json,
};
use serde::Deserialize;

use crate::{
    auth::AuthUser,
    error::AppError,
    puzzles::drill::{self, Answer, DrillView},
    state::AppState,
};

#[derive(Debug, Deserialize)]
pub struct AnswerBody {
    pub option_id: String,
    pub move_uci: String,
    /// The browser engine's verdict on `move_uci` (win chance drop under 10).
    pub move_ok: bool,
}

/// `GET /v1/drill/next`: 404 `none` when the user has no drill positions.
pub async fn next(State(state): State<AppState>, auth: AuthUser) -> Result<Json<DrillView>, AppError> {
    let view = drill::next(&state.db, auth.id)
        .await?
        .ok_or_else(|| AppError::api(StatusCode::NOT_FOUND, "none", "No drill positions yet."))?;
    Ok(Json(view))
}

/// `POST /v1/drill/{id}/answer`
pub async fn answer(
    State(state): State<AppState>,
    auth: AuthUser,
    Path(id): Path<String>,
    Json(body): Json<AnswerBody>,
) -> Result<Json<Answer>, AppError> {
    let result = drill::answer(&state.db, auth.id, &id, &body.option_id, &body.move_uci, body.move_ok).await?;
    Ok(Json(result))
}
