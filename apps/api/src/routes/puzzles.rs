use axum::{
    extract::{Path, Query, State},
    http::StatusCode,
    Json,
};
use serde::{Deserialize, Serialize};

use crate::{
    auth::AuthUser,
    error::AppError,
    puzzles::{
        attempt,
        model::Puzzle,
        rush,
        select::{self, Source},
    },
    state::AppState,
};

/// Most offline attempts accepted in one bulk call.
const MAX_BULK: usize = 200;

#[derive(Debug, Deserialize)]
pub struct NextQuery {
    pub n: Option<usize>,
    pub theme: Option<String>,
    /// `own` (the default) or `library` (spec 14 §1).
    pub source: Option<String>,
}

#[derive(Debug, Deserialize)]
pub struct SourceQuery {
    pub source: Option<String>,
}

#[derive(Debug, Deserialize)]
pub struct BatchQuery {
    pub n: Option<usize>,
    pub source: Option<String>,
}

/// Parses `source=own|library`; absent means own.
fn source_of(raw: Option<&str>) -> Result<Source, AppError> {
    Source::parse(raw).ok_or_else(|| AppError::api(StatusCode::BAD_REQUEST, "bad_source", "source must be own or library."))
}

/// Contract `{items, puzzle_rating}`.
#[derive(Debug, Serialize)]
pub struct PuzzleSet {
    pub items: Vec<Puzzle>,
    pub puzzle_rating: f32,
}

#[derive(Debug, Deserialize)]
pub struct AttemptBody {
    pub solved: bool,
    pub ms: i32,
}

#[derive(Debug, Deserialize)]
pub struct BulkBody {
    pub items: Vec<attempt::BulkItem>,
}

#[derive(Debug, Serialize)]
pub struct BulkResult {
    pub puzzle_rating: f32,
}

async fn set(
    state: &AppState,
    user_id: uuid::Uuid,
    n: usize,
    theme: Option<&str>,
    source: Source,
) -> Result<Json<PuzzleSet>, AppError> {
    let (items, puzzle_rating) = select::pick(&state.db, user_id, n, theme, source).await?;
    Ok(Json(PuzzleSet { items, puzzle_rating }))
}

/// `GET /v1/puzzles/next?n=10&theme=&source=own|library`
pub async fn next(
    State(state): State<AppState>,
    auth: AuthUser,
    Query(q): Query<NextQuery>,
) -> Result<Json<PuzzleSet>, AppError> {
    let source = source_of(q.source.as_deref())?;
    set(&state, auth.id, q.n.unwrap_or(10).clamp(1, 50), q.theme.as_deref(), source).await
}

/// Contract `{items}` for the timed rush (spec 13 §3).
#[derive(Debug, Serialize)]
pub struct RushSet {
    pub items: Vec<Puzzle>,
}

/// Contract `{items:[{theme, count}]}`.
#[derive(Debug, Serialize)]
pub struct ThemeSet {
    pub items: Vec<select::ThemeCount>,
}

/// `GET /v1/puzzles/themes?source=own`: the user's own puzzle themes, most common first. Other sources are 400.
pub async fn themes(
    State(state): State<AppState>,
    auth: AuthUser,
    Query(q): Query<SourceQuery>,
) -> Result<Json<ThemeSet>, AppError> {
    match source_of(q.source.as_deref())? {
        Source::Own => {}
        Source::Library => {
            return Err(AppError::api(StatusCode::BAD_REQUEST, "bad_source", "source must be own for themes."))
        }
    }
    let items = select::own_themes(&state.db, auth.id).await?;
    Ok(Json(ThemeSet { items }))
}

/// `GET /v1/puzzles/rush`: 40 Lichess puzzles climbing in rating. Records nothing.
pub async fn rush_run(State(state): State<AppState>, _auth: AuthUser) -> Result<Json<RushSet>, AppError> {
    let items = rush::pick(&state.db).await?;
    Ok(Json(RushSet { items }))
}

/// `GET /v1/puzzles/batch?n=50&source=own|library`, for offline play.
pub async fn batch(
    State(state): State<AppState>,
    auth: AuthUser,
    Query(q): Query<BatchQuery>,
) -> Result<Json<PuzzleSet>, AppError> {
    let source = source_of(q.source.as_deref())?;
    set(&state, auth.id, q.n.unwrap_or(50).clamp(1, 50), None, source).await
}

/// `POST /v1/puzzles/{id}/attempt`. Another user's own puzzle is a 404.
pub async fn attempt(
    State(state): State<AppState>,
    auth: AuthUser,
    Path(id): Path<String>,
    Json(body): Json<AttemptBody>,
) -> Result<Json<attempt::Attempt>, AppError> {
    let result = attempt::submit(&state.db, auth.id, &id, body.solved, body.ms)
        .await?
        .ok_or_else(|| AppError::api(StatusCode::NOT_FOUND, "not_found", "Puzzle not found."))?;
    Ok(Json(result))
}

/// `POST /v1/puzzles/attempts/bulk`: offline attempts, applied in order.
pub async fn bulk(
    State(state): State<AppState>,
    auth: AuthUser,
    Json(body): Json<BulkBody>,
) -> Result<Json<BulkResult>, AppError> {
    if body.items.len() > MAX_BULK {
        return Err(AppError::api(StatusCode::BAD_REQUEST, "too_many", "At most 200 attempts per call."));
    }
    let puzzle_rating = attempt::submit_many(&state.db, auth.id, &body.items).await?;
    Ok(Json(BulkResult { puzzle_rating }))
}
