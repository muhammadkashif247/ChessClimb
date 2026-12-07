use axum::{extract::State, Json};
use serde::Deserialize;
use serde_json::{json, Value};

use crate::{auth::AuthUser, coach::chat, error::AppError, state::AppState};

/// `GET /v1/coach/messages`: the last 50 messages and today's remaining allowance.
pub async fn messages(State(state): State<AppState>, auth: AuthUser) -> Result<Json<Value>, AppError> {
    let listing = chat::list(&state, auth.id).await?;
    Ok(Json(json!({"items": listing.items, "remaining_today": listing.remaining_today})))
}

#[derive(Debug, Deserialize)]
pub struct SendBody {
    pub content: String,
    pub fen: Option<String>,
}

/// `POST /v1/coach/messages`: 429 `coach_limit` over the daily limit, 503 `coach_unavailable` when no model answers.
pub async fn send(
    State(state): State<AppState>,
    auth: AuthUser,
    Json(body): Json<SendBody>,
) -> Result<Json<Value>, AppError> {
    let reply = chat::send(&state, auth.id, &body.content, body.fen.as_deref()).await?;
    Ok(Json(json!({"reply": reply.reply, "remaining_today": reply.remaining_today})))
}
