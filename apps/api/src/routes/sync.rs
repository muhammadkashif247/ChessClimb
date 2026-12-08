use axum::{body::Bytes, extract::State, http::StatusCode, Json};
use serde::{Deserialize, Serialize};

use crate::{
    auth::AuthUser,
    error::AppError,
    state::AppState,
    sync::{self, status::{analysis_counts, AnalysisCounts}, StepView},
    user::{self, SyncState},
};

#[derive(Debug, Deserialize, Default)]
pub struct StepBody {
    #[serde(default)]
    pub start: bool,
}

/// `POST /v1/sync/step {start?}`: one chess.com month per call (spec 09). An empty body is `{}`.
pub async fn step(State(state): State<AppState>, auth: AuthUser, body: Bytes) -> Result<Json<StepView>, AppError> {
    let start = if body.iter().all(u8::is_ascii_whitespace) {
        false
    } else {
        serde_json::from_slice::<StepBody>(&body)
            .map_err(|_| AppError::api(StatusCode::BAD_REQUEST, "bad_body", "Body must be JSON: {start?: bool}."))?
            .start
    };
    Ok(Json(sync::step(&state, auth.id, start).await?))
}

#[derive(Serialize)]
pub struct SyncStatus {
    pub sync_state: SyncState,
    pub analysis: AnalysisCounts,
}

/// `GET /v1/sync/status`.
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
