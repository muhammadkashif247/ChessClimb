use axum::{extract::State, http::StatusCode, Json};
use serde::Serialize;
use serde_json::{json, Value};

use crate::{
    auth::AuthUser,
    error::AppError,
    jobs,
    state::AppState,
    sync::status::{analysis_counts, AnalysisCounts},
    user::{self, SyncState},
};

#[derive(Serialize)]
pub struct SyncStatus {
    pub sync_state: SyncState,
    pub analysis: AnalysisCounts,
}

pub async fn trigger(State(state): State<AppState>, auth: AuthUser) -> Result<(StatusCode, Json<Value>), AppError> {
    // A duplicate is already queued; the answer is the same either way.
    jobs::enqueue(&state.db, "sync_incremental", auth.id).await?;
    Ok((StatusCode::ACCEPTED, Json(json!({"queued": true}))))
}

pub async fn status(State(state): State<AppState>, auth: AuthUser) -> Result<Json<SyncStatus>, AppError> {
    let user = user::load(&state.db, auth.id)
        .await?
        .ok_or_else(AppError::unauthorized)?;
    let analysis = analysis_counts(&state.db, auth.id).await?;
    Ok(Json(SyncStatus {
        sync_state: user.sync_state,
        analysis,
    }))
}
