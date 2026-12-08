use anyhow::anyhow;
use axum::http::StatusCode;
use chrono::{DateTime, Duration, Utc};
use serde::Serialize;
use sqlx::PgPool;
use uuid::Uuid;

use super::codes::{hash_token, session_token, verification_code};
use crate::{
    chesscom::dto::Profile,
    error::AppError,
    state::AppState,
    user::{self, User},
};

const VERIFICATION_MINUTES: i64 = 30;

#[derive(Debug, Serialize)]
pub struct StartResponse {
    pub verification_id: Uuid,
    pub code: String,
    pub username: String,
    pub expires_at: DateTime<Utc>,
}

#[derive(Debug, Serialize)]
pub struct VerifyResponse {
    pub token: String,
    pub user: User,
}

fn unknown_user() -> AppError {
    AppError::api(StatusCode::NOT_FOUND, "unknown_user", "No chess.com player has that username.")
}

fn code_not_found() -> AppError {
    AppError::api(
        StatusCode::BAD_REQUEST,
        "code_not_found",
        "The code is not in your chess.com profile location yet.",
    )
}

/// chess.com usernames are letters, digits, `-` and `_`. Anything else never reaches the URL.
fn valid_username(name: &str) -> bool {
    !name.is_empty() && name.len() <= 30 && name.bytes().all(|b| b.is_ascii_alphanumeric() || b == b'-' || b == b'_')
}

pub async fn start(state: &AppState, raw_username: &str) -> Result<StartResponse, AppError> {
    let requested = raw_username.trim().to_ascii_lowercase();
    if !valid_username(&requested) {
        return Err(unknown_user());
    }
    let profile = state
        .chesscom
        .profile(&requested, false)
        .await?
        .ok_or_else(unknown_user)?;
    let username = profile.username.to_ascii_lowercase();
    let code = verification_code();
    let expires_at = Utc::now() + Duration::minutes(VERIFICATION_MINUTES);
    let verification_id = sqlx::query_scalar::<_, Uuid>(
        "insert into verifications (username, player_id, code, expires_at) \
         values ($1, $2, $3, $4) returning id",
    )
    .bind(&username)
    .bind(profile.player_id)
    .bind(&code)
    .bind(expires_at)
    .fetch_one(&state.db)
    .await?;
    Ok(StartResponse {
        verification_id,
        code,
        username,
        expires_at,
    })
}

pub async fn verify(state: &AppState, verification_id: Uuid) -> Result<VerifyResponse, AppError> {
    let db = &state.db;
    // The location check runs before the code is consumed, so a failed check does not burn it.
    let pending: Option<(String, String)> = sqlx::query_as(
        "select username, code from verifications where id = $1 and not used and expires_at > now()",
    )
    .bind(verification_id)
    .fetch_optional(db)
    .await?;
    let Some((username, code)) = pending else {
        return Err(explain_missing(db, verification_id).await?);
    };

    let profile = state.chesscom.profile(&username, true).await?.ok_or_else(unknown_user)?;
    if !state.cfg.auth_dev_bypass && !location_has_code(&profile, &code) {
        return Err(code_not_found());
    }

    // Atomic consume: of two concurrent verifies of one id, only one gets a row back.
    let consumed: Option<(Uuid,)> = sqlx::query_as(
        "update verifications set used = true where id = $1 and not used and expires_at > now() returning id",
    )
    .bind(verification_id)
    .fetch_optional(db)
    .await?;
    if consumed.is_none() {
        return Err(code_not_found());
    }

    let user_id = upsert_user(db, &profile).await?;
    open_session(db, user_id).await
}

/// Starts a 30-day session for `user_id` and returns its token with the user. Shared by verify and
/// device-code redeem. The sliding expiry in `auth/extractor.rs` keeps active sessions alive.
pub async fn open_session(db: &PgPool, user_id: Uuid) -> Result<VerifyResponse, AppError> {
    let token = session_token();
    sqlx::query(
        "insert into sessions (token_hash, user_id, expires_at) values ($1, $2, now() + interval '30 days')",
    )
    .bind(hash_token(&token))
    .bind(user_id)
    .execute(db)
    .await?;
    let user = user::load(db, user_id)
        .await?
        .ok_or_else(|| anyhow!("user {user_id} vanished during sign-in"))?;
    Ok(VerifyResponse { token, user })
}

/// Why a verification cannot be consumed: unknown (404), already used (400), or expired (410).
async fn explain_missing(db: &PgPool, verification_id: Uuid) -> Result<AppError, sqlx::Error> {
    let row: Option<(bool,)> = sqlx::query_as("select used from verifications where id = $1")
        .bind(verification_id)
        .fetch_optional(db)
        .await?;
    Ok(match row {
        None => AppError::api(StatusCode::NOT_FOUND, "unknown_verification", "Start sign-in again."),
        Some((true,)) => code_not_found(),
        Some((false,)) => AppError::api(StatusCode::GONE, "expired", "The code expired. Start sign-in again."),
    })
}

fn location_has_code(profile: &Profile, code: &str) -> bool {
    profile.location.as_deref().is_some_and(|loc| loc.contains(code))
}

/// Keyed by chess.com player id, so a renamed account keeps its data. The sync starts from the web app.
async fn upsert_user(db: &PgPool, profile: &Profile) -> Result<Uuid, AppError> {
    let id: Uuid = sqlx::query_scalar(
        "insert into users (chesscom_player_id, username, avatar_url) values ($1, $2, $3) \
         on conflict (chesscom_player_id) do update set username = excluded.username, \
           avatar_url = excluded.avatar_url \
         returning id",
    )
    .bind(profile.player_id)
    .bind(profile.username.to_ascii_lowercase())
    .bind(&profile.avatar)
    .fetch_one(db)
    .await?;
    Ok(id)
}

pub async fn logout(db: &PgPool, token_hash: &[u8]) -> Result<(), AppError> {
    sqlx::query("delete from sessions where token_hash = $1")
        .bind(token_hash)
        .execute(db)
        .await?;
    Ok(())
}
