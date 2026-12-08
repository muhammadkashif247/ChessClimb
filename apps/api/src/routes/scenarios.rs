use axum::{
    extract::{Path, State},
    http::StatusCode,
    Json,
};
use serde::Deserialize;
use uuid::Uuid;

use crate::{
    auth::AuthUser,
    error::AppError,
    scenarios::{list, run::{self, Started}, run_end::{self, Verdict}, run_load},
    state::AppState,
};

#[derive(Debug, Deserialize)]
pub struct FinishBody {
    /// Both sides' moves from the run's position, user first.
    pub moves_uci: Vec<String>,
    /// The final evaluation from the user's view. Ignored for a checkmate or stalemate.
    pub final_cp: Option<i32>,
    pub final_mate: Option<i32>,
}

fn parse_id(id: &str) -> Result<Uuid, AppError> {
    Uuid::parse_str(id).map_err(|_| AppError::api(StatusCode::NOT_FOUND, "not_found", "Not found."))
}

/// `GET /v1/scenarios`
pub async fn groups(State(state): State<AppState>, auth: AuthUser) -> Result<Json<list::Groups>, AppError> {
    Ok(Json(list::groups(&state.db, auth.id).await?))
}

/// `POST /v1/scenarios/{id}/runs`
pub async fn start(
    State(state): State<AppState>,
    auth: AuthUser,
    Path(id): Path<String>,
) -> Result<Json<Started>, AppError> {
    let scenario_id = parse_id(&id)?;
    Ok(Json(run::start(&state, auth.id, scenario_id).await?))
}

/// `POST /v1/scenario-runs/{id}/finish`: judges the finished line and stores the run once.
pub async fn finish(
    State(state): State<AppState>,
    auth: AuthUser,
    Path(id): Path<String>,
    Json(body): Json<FinishBody>,
) -> Result<Json<Verdict>, AppError> {
    let run_id = parse_id(&id)?;
    let run = run_load::load(&state.db, auth.id, run_id).await?;
    let verdict = run_end::finish(&state.db, &run, &body.moves_uci, body.final_cp, body.final_mate).await?;
    Ok(Json(verdict))
}
