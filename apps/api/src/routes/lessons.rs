use axum::{
    extract::{Path, State},
    http::StatusCode,
    response::{IntoResponse, Response},
    Json,
};
use serde::Deserialize;
use serde_json::json;

use crate::{
    auth::AuthUser,
    error::AppError,
    lessons::{detail::{self, Detail}, list::{self, LessonList}, store, topics},
    state::AppState,
};

fn not_found() -> AppError {
    AppError::api(StatusCode::NOT_FOUND, "not_found", "Lesson not found.")
}

/// `GET /v1/lessons`.
pub async fn list(State(state): State<AppState>, auth: AuthUser) -> Result<Json<LessonList>, AppError> {
    Ok(Json(list::list(&state.db, auth.id).await?))
}

/// `GET /v1/lessons/{id}`: 200 with the lesson, or 202 `generating` while the job runs.
pub async fn get(State(state): State<AppState>, auth: AuthUser, Path(id): Path<String>) -> Result<Response, AppError> {
    match detail::detail(&state.db, auth.id, &id).await?.ok_or_else(not_found)? {
        Detail::Ready(page) => Ok(Json(page).into_response()),
        Detail::Generating => Ok((StatusCode::ACCEPTED, Json(json!({"status": "generating"}))).into_response()),
    }
}

#[derive(Debug, Deserialize)]
pub struct CompleteBody {
    pub quiz_score: i32,
}

/// `POST /v1/lessons/{id}/complete`: 204.
pub async fn complete(
    State(state): State<AppState>,
    auth: AuthUser,
    Path(id): Path<String>,
    Json(body): Json<CompleteBody>,
) -> Result<StatusCode, AppError> {
    if topics::find(&id).is_none() {
        return Err(not_found());
    }
    let quiz_len = store::content(&state.db, &id).await?.map_or(0, |draft| draft.quiz.len());
    let score = body.quiz_score.clamp(0, i32::try_from(quiz_len).unwrap_or(i32::MAX));
    store::complete(&state.db, auth.id, &id, score).await?;
    Ok(StatusCode::NO_CONTENT)
}
