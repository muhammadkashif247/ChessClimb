use axum::{
    extract::FromRequestParts,
    http::{header::AUTHORIZATION, request::Parts},
};
use uuid::Uuid;

use super::codes::hash_token;
use crate::{error::AppError, state::AppState};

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
        let id = sqlx::query_scalar::<_, Uuid>(
            "select user_id from sessions where token_hash = $1 and expires_at > now()",
        )
        .bind(&token_hash)
        .fetch_optional(&state.db)
        .await?
        .ok_or_else(AppError::unauthorized)?;
        Ok(Self { id, token_hash })
    }
}
