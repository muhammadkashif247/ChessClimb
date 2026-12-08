use axum::{
    extract::{Path, State},
    http::StatusCode,
    Json,
};
use serde::Deserialize;

use crate::{
    auth::AuthUser,
    error::AppError,
    lessons::{detail::{self, LessonView}, draft::LessonDraft, list::{self, LessonList}, store, topics, validate},
    state::AppState,
};

fn not_found() -> AppError {
    AppError::api(StatusCode::NOT_FOUND, "not_found", "Lesson not found.")
}

/// `GET /v1/lessons`.
pub async fn list(State(state): State<AppState>, auth: AuthUser) -> Result<Json<LessonList>, AppError> {
    Ok(Json(list::list(&state.db, auth.id).await?))
}

/// `GET /v1/lessons/{id}`: the outline, tutorials and the user's own content (null until generated).
pub async fn get(State(state): State<AppState>, auth: AuthUser, Path(id): Path<String>) -> Result<Json<LessonView>, AppError> {
    Ok(Json(detail::detail(&state.db, auth.id, &id).await?.ok_or_else(not_found)?))
}

#[derive(Debug, Deserialize)]
pub struct PutBody {
    pub content: LessonDraft,
    pub model: String,
}

/// `PUT /v1/lessons/{id}`: saves the user's lesson after the checks in spec 09. 204 on success.
pub async fn put(
    State(state): State<AppState>,
    auth: AuthUser,
    Path(id): Path<String>,
    Json(body): Json<PutBody>,
) -> Result<StatusCode, AppError> {
    if topics::find(&id).is_none() {
        return Err(not_found());
    }
    validate::check(&body.content, &body.model)
        .map_err(|message| AppError::api(StatusCode::BAD_REQUEST, "bad_lesson", message))?;
    store::upsert(&state.db, auth.id, &id, &body.content, &body.model).await?;
    Ok(StatusCode::NO_CONTENT)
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
    let quiz_len = store::content(&state.db, auth.id, &id).await?.map_or(0, |draft| draft.quiz.len());
    let score = body.quiz_score.clamp(0, i32::try_from(quiz_len).unwrap_or(i32::MAX));
    store::complete(&state.db, auth.id, &id, score).await?;
    Ok(StatusCode::NO_CONTENT)
}
