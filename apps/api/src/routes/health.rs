use axum::{extract::State, Json};
use serde_json::{json, Value};

use crate::state::AppState;

/// `GET /healthz`: no auth.
pub async fn healthz(State(state): State<AppState>) -> Json<Value> {
    let db = sqlx::query_scalar::<_, i32>("select 1")
        .fetch_one(&state.db)
        .await
        .is_ok();
    Json(json!({"ok": db, "db": db}))
}
