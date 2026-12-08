use axum::{extract::State, Json};
use serde::Serialize;
use serde_json::Value;

use crate::{auth::AuthUser, error::AppError, state::AppState, stats, stats::deep};

#[derive(Serialize)]
pub struct InsightsResponse {
    pub all_games: Value,
    pub weakness: Value,
    pub computed_at: chrono::DateTime<chrono::Utc>,
}

pub async fn get(State(state): State<AppState>, auth: AuthUser) -> Result<Json<InsightsResponse>, AppError> {
    let stored = stats::insights(&state.db, auth.id)
        .await?
        .ok_or_else(|| AppError::api(axum::http::StatusCode::NOT_FOUND, "not_ready", "Your stats are not ready yet."))?;
    Ok(Json(InsightsResponse {
        all_games: stored.all_games,
        weakness: stored.weakness,
        computed_at: stored.computed_at,
    }))
}

/// Contract of `GET /v1/insights/deep` (spec 13 §7).
#[derive(Serialize)]
pub struct DeepResponse {
    pub phases: deep::Phases,
    pub hours: Vec<deep::Hour>,
}

/// `GET /v1/insights/deep`. Always 200: empty phases and zero hours when there is no data.
pub async fn deep(State(state): State<AppState>, auth: AuthUser) -> Result<Json<DeepResponse>, AppError> {
    let moves = stats::deep_moves(&state.db, auth.id).await?;
    let hours = stats::deep_hours(&state.db, auth.id).await?;
    Ok(Json(DeepResponse {
        phases: deep::summarize(&moves),
        hours: deep::fill_hours(&hours),
    }))
}
