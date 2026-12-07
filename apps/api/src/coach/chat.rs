//! Coach chat (spec 03, `coach_chat`): `POST /v1/coach/messages` and `GET /v1/coach/messages`.
//! Never cached. Limited per user per UTC day; both messages are stored only after a reply.
use axum::http::StatusCode;
use chrono::{DateTime, Utc};
use serde::Serialize;
use sqlx::PgPool;
use uuid::Uuid;

use super::{chat_context, chat_position, profile};
use crate::{
    error::AppError,
    llm::{usage, LlmError, Message},
    lessons::band::band_for,
    state::AppState,
};

const MAX_CHARS: usize = 2000;
const HISTORY: i64 = 6;
const LISTED: i64 = 50;
const REPLY_TOKENS: u32 = 400;

/// Contract `CoachMessage`.
#[derive(Debug, Serialize, sqlx::FromRow)]
pub struct StoredMessage {
    pub role: String,
    pub content: String,
    pub created_at: DateTime<Utc>,
}

pub struct Reply {
    pub reply: String,
    pub remaining_today: i64,
}

pub struct Listing {
    pub items: Vec<StoredMessage>,
    pub remaining_today: i64,
}

/// The last messages (oldest first) and what is left of today's allowance.
pub async fn list(state: &AppState, user_id: Uuid) -> Result<Listing, AppError> {
    let mut items = sqlx::query_as::<_, StoredMessage>(
        "select role, content, created_at from coach_messages where user_id = $1 order by id desc limit $2",
    )
    .bind(user_id)
    .bind(LISTED)
    .fetch_all(&state.db)
    .await?;
    items.reverse();
    let used = usage::read(&state.db, user_id, usage::CHAT_KIND).await?;
    Ok(Listing {
        items,
        remaining_today: remaining(state, used),
    })
}

/// Answers one message. `fen`, when given, adds engine facts for that position.
pub async fn send(state: &AppState, user_id: Uuid, content: &str, fen: Option<&str>) -> Result<Reply, AppError> {
    let content = content.trim();
    if content.is_empty() || content.chars().count() > MAX_CHARS {
        return Err(AppError::api(StatusCode::BAD_REQUEST, "invalid_message", "Write 1 to 2000 characters."));
    }
    // Reserved before any context, engine or model work, so a burst cannot run past the daily limit.
    let Some(used) = usage::reserve(&state.db, user_id, usage::CHAT_KIND, state.cfg.coach_daily_limit).await? else {
        return Err(limit_reached());
    };
    let reply = match answer(state, user_id, content, fen).await {
        Ok(reply) => reply,
        Err(err) => {
            usage::release(&state.db, user_id, usage::CHAT_KIND).await?;
            return Err(err);
        }
    };
    sqlx::query(
        "insert into coach_messages (user_id, role, content) values ($1, 'user', $2), ($1, 'assistant', $3)",
    )
    .bind(user_id)
    .bind(content)
    .bind(&reply)
    .execute(&state.db)
    .await?;
    Ok(Reply {
        reply,
        remaining_today: remaining(state, used),
    })
}

/// The model's reply to one validated message, with the context, history and any engine facts.
async fn answer(state: &AppState, user_id: Uuid, content: &str, fen: Option<&str>) -> Result<String, AppError> {
    let prof = profile::load(&state.db, user_id).await?;
    let context = chat_context::text(&state.db, user_id, &prof).await?;
    let position = match fen {
        Some(fen) => chat_position::facts(state, fen).await?,
        None => None,
    };
    let system = format!(
        "You are a friendly chess coach for a {} player. Use only the facts given here and in the \
         context. Never invent moves or lines. If asked to analyse a game without a position, suggest \
         opening that game's review page. Keep replies short and plain.\n\nPlayer context:\n{context}",
        band_for(prof.rating)
    );
    let mut msgs = vec![Message::new("system", system)];
    msgs.extend(history(&state.db, user_id).await?);
    let question = match position {
        Some(facts) => format!("{content}\n\n{facts}"),
        None => content.to_string(),
    };
    msgs.push(Message::new("user", question));
    state.llm.text(&msgs, REPLY_TOKENS).await.map_err(|err| match err {
        LlmError::Db(err) => err.into(),
        _ => AppError::api(
            StatusCode::SERVICE_UNAVAILABLE,
            "coach_unavailable",
            "The coach is resting. Try again in a few minutes.",
        ),
    })
}

fn limit_reached() -> AppError {
    AppError::api(
        StatusCode::TOO_MANY_REQUESTS,
        "coach_limit",
        "You have used today's coach messages. Try again tomorrow.",
    )
}

fn remaining(state: &AppState, used: i64) -> i64 {
    (state.cfg.coach_daily_limit - used).max(0)
}

/// The last few messages, oldest first, as chat messages.
async fn history(db: &PgPool, user_id: Uuid) -> Result<Vec<Message>, sqlx::Error> {
    let mut rows = sqlx::query_as::<_, StoredMessage>(
        "select role, content, created_at from coach_messages where user_id = $1 order by id desc limit $2",
    )
    .bind(user_id)
    .bind(HISTORY)
    .fetch_all(db)
    .await?;
    rows.reverse();
    Ok(rows
        .into_iter()
        .map(|m| Message::new(if m.role == "assistant" { "assistant" } else { "user" }, m.content))
        .collect())
}
