use axum::{extract::State, Json};
use serde::Serialize;
use serde_json::Value;

use crate::{auth::AuthUser, error::AppError, state::AppState, stats};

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
