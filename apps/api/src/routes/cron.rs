use axum::{extract::State, http::{HeaderMap, StatusCode}, Json};
use serde_json::{json, Value};

use crate::{cron, error::AppError, state::AppState};

/// `GET /v1/cron/daily`: Vercel Cron, authorised by `CRON_SECRET` (not by the BFF secret).
pub async fn daily(State(state): State<AppState>, headers: HeaderMap) -> Result<Json<Value>, AppError> {
    if !cron::bearer_ok(&headers, &state.cfg.cron_secret) {
        return Err(AppError::api(StatusCode::UNAUTHORIZED, "bad_cron_secret", "Missing or wrong cron secret."));
    }
    cron::prune(&state.db).await?;
    Ok(Json(json!({"ok": true})))
}
