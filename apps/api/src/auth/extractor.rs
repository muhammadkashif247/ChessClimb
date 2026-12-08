use axum::{
    extract::FromRequestParts,
    http::{header::AUTHORIZATION, request::Parts},
};
use chrono::{DateTime, Utc};
use sqlx::PgPool;
use uuid::Uuid;

use super::codes::hash_token;
use crate::{error::AppError, state::AppState};

/// A session with less than this left is extended to the full 30 days on use (sliding expiry).
const SLIDE_BELOW_DAYS: i64 = 15;

/// The signed-in user: `Authorization: Bearer <token>` → session → user. Otherwise 401.
#[derive(Debug, Clone)]
pub struct AuthUser {
    pub id: Uuid,
    pub token_hash: Vec<u8>,
}

impl FromRequestParts<AppState> for AuthUser {
    type Rejection = AppError;

    async fn from_request_parts(parts: &mut Parts, state: &AppState) -> Result<Self, Self::Rejection> {
        let token = parts
            .headers
            .get(AUTHORIZATION)
            .and_then(|v| v.to_str().ok())
            .and_then(|v| v.strip_prefix("Bearer "))
            .map(str::trim)
            .ok_or_else(AppError::unauthorized)?;
        let token_hash = hash_token(token);
        let (id, expires_at) = sqlx::query_as::<_, (Uuid, DateTime<Utc>)>(
            "select user_id, expires_at from sessions where token_hash = $1 and expires_at > now()",
        )
        .bind(&token_hash)
        .fetch_optional(&state.db)
        .await?
        .ok_or_else(AppError::unauthorized)?;
        if expires_at - Utc::now() < chrono::Duration::days(SLIDE_BELOW_DAYS) {
            extend_session(&state.db, &token_hash).await?;
        }
        Ok(Self { id, token_hash })
    }
}

/// Resets the session to the full 30 days. Runs at most about once per 15 days per session.
async fn extend_session(db: &PgPool, token_hash: &[u8]) -> Result<(), AppError> {
    sqlx::query("update sessions set expires_at = now() + interval '30 days' where token_hash = $1")
        .bind(token_hash)
        .execute(db)
        .await?;
    Ok(())
}
