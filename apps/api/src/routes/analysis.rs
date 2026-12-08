//! The browser-engine analysis endpoints (spec 09).
use axum::{
    extract::{
        rejection::{JsonRejection, PathRejection, QueryRejection},
        Path, Query, State,
    },
    http::StatusCode,
    Json,
};
use serde::Deserialize;
use serde_json::{json, Value};
use uuid::Uuid;

use crate::{
    analysis::{eval_type::Eval, queue, submit::{self, Outcome}},
    auth::AuthUser,
    error::AppError,
    state::AppState,
};

#[derive(Debug, Deserialize)]
pub struct QueueQuery {
    pub n: Option<i64>,
}

/// A body, path or query that the extractor refuses, in the contract's error shape.
fn bad_request(_: impl std::fmt::Display) -> AppError {
    AppError::api(StatusCode::BAD_REQUEST, "bad_request", "The request is not valid.")
}

/// `GET /v1/analysis/queue?n=3`: the games the browser should analyse next.
pub async fn queue(
    State(state): State<AppState>,
    auth: AuthUser,
    query: Result<Query<QueueQuery>, QueryRejection>,
) -> Result<Json<queue::Queue>, AppError> {
    let Query(q) = query.map_err(bad_request)?;
    let n = q.n.unwrap_or(3).clamp(1, 10);
    Ok(Json(queue::next(&state.db, auth.id, n).await?))
}

#[derive(Debug, Deserialize)]
pub struct SubmitBody {
    pub evals: Vec<Eval>,
}

/// `POST /v1/analysis/{game_id} {evals}`: 200 `{status:'done', refreshed}`; 400 `bad_evals` or
/// `bad_request`; 404.
pub async fn submit(
    State(state): State<AppState>,
    auth: AuthUser,
    path: Result<Path<String>, PathRejection>,
    body: Result<Json<SubmitBody>, JsonRejection>,
) -> Result<Json<Value>, AppError> {
    let Path(id) = path.map_err(bad_request)?;
    let Json(body) = body.map_err(bad_request)?;
    let not_found = || AppError::api(StatusCode::NOT_FOUND, "not_found", "Game not found.");
    let game_id = Uuid::parse_str(&id).map_err(|_| not_found())?;
    match submit::submit(&state, auth.id, game_id, body.evals).await? {
        Outcome::NotFound => Err(not_found()),
        Outcome::BadEvals(message) => Err(AppError::api(StatusCode::BAD_REQUEST, "bad_evals", message)),
        Outcome::Done { refreshed } => Ok(Json(json!({"status": "done", "refreshed": refreshed}))),
    }
}
