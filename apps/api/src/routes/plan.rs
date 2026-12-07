use axum::{extract::State, Json};
use chrono::Utc;
use serde::Serialize;

use crate::{auth::AuthUser, error::AppError, goals::daily::{self, PlanItem}, state::AppState};

#[derive(Serialize)]
pub struct PlanResponse {
    pub items: Vec<PlanItem>,
}

/// `GET /v1/plan/today`.
pub async fn today(State(state): State<AppState>, auth: AuthUser) -> Result<Json<PlanResponse>, AppError> {
    let items = daily::today(&state.db, auth.id, Utc::now()).await?;
    Ok(Json(PlanResponse { items }))
}
