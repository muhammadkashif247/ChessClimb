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
    scenarios::{list, run::{self, Started, Turn}},
    state::AppState,
};

#[derive(Debug, Deserialize)]
pub struct MoveBody {
    pub uci: String,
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

/// `POST /v1/scenario-runs/{id}/move`
pub async fn play(
    State(state): State<AppState>,
    auth: AuthUser,
    Path(id): Path<String>,
    Json(body): Json<MoveBody>,
) -> Result<Json<Turn>, AppError> {
    let run_id = parse_id(&id)?;
    Ok(Json(run::play(&state, auth.id, run_id, &body.uci).await?))
}
