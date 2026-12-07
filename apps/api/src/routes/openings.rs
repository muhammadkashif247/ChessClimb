use axum::{
    extract::{Path, State},
    Json,
};
use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};

use crate::{
    auth::AuthUser,
    error::AppError,
    openings::{deviation, drill, repertoire},
    state::AppState,
};

/// Contract `GET /openings/repertoire`: the user's band, then its four trees.
#[derive(Debug, Serialize)]
pub struct RepertoireView {
    pub band: &'static str,
    #[serde(flatten)]
    pub trees: repertoire::Band,
}

#[derive(Debug, Deserialize)]
pub struct PassedBody {
    pub passed: bool,
}

#[derive(Debug, Serialize)]
pub struct NextDue {
    pub next_due_at: Option<DateTime<Utc>>,
}

#[derive(Debug, Serialize)]
pub struct Deviations {
    pub items: Vec<deviation::Deviation>,
}

/// `GET /v1/openings/repertoire`
pub async fn repertoire(State(state): State<AppState>, auth: AuthUser) -> Result<Json<RepertoireView>, AppError> {
    let band = repertoire::band_of_user(&state.db, auth.id).await?;
    let trees = repertoire::band(band).cloned().unwrap_or_default();
    Ok(Json(RepertoireView { band, trees }))
}

/// `GET /v1/openings/drill`
pub async fn drill_next(State(state): State<AppState>, auth: AuthUser) -> Result<Json<drill::DrillLine>, AppError> {
    Ok(Json(drill::next(&state.db, auth.id).await?))
}

/// `POST /v1/openings/drill/{line_id}`
pub async fn drill_answer(
    State(state): State<AppState>,
    auth: AuthUser,
    Path(line_id): Path<String>,
    Json(body): Json<PassedBody>,
) -> Result<Json<NextDue>, AppError> {
    let next_due_at = drill::answer(&state.db, auth.id, &line_id, body.passed).await?;
    Ok(Json(NextDue { next_due_at }))
}

/// `GET /v1/openings/deviations`
pub async fn deviations(State(state): State<AppState>, auth: AuthUser) -> Result<Json<Deviations>, AppError> {
    let items = deviation::report(&state.db, auth.id).await?;
    Ok(Json(Deviations { items }))
}
