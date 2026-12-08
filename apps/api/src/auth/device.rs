//! Sign in on another device: a signed-in device issues an 8-character code (shown as `XXXX-XXXX`), and
//! another device redeems it for its own session. Codes are stored as sha256 of the normalised form.
use axum::http::StatusCode;
use chrono::{Duration, Utc};
use rand::Rng;
use serde::Serialize;
use sqlx::PgPool;
use uuid::Uuid;

use super::{codes::hash_token, service::{open_session, VerifyResponse}};
use crate::error::AppError;

/// 32 characters with no 0, O, 1 or I, so a code read aloud or copied by hand is not ambiguous.
const ALPHABET: &[u8] = b"ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const CODE_LEN: usize = 8;
const VALID_MINUTES: i64 = 10;

#[derive(Debug, Serialize)]
pub struct DeviceCodeResponse {
    pub code: String,
}

/// Uppercases and drops whitespace and dashes, so `abcd-2345` and `ABCD2345` are the same code.
pub fn normalize(raw: &str) -> String {
    raw.chars()
        .filter(|c| !c.is_whitespace() && *c != '-')
        .map(|c| c.to_ascii_uppercase())
        .collect()
}

/// Hash stored in `device_codes.code_hash`.
fn code_hash(normalized: &str) -> Vec<u8> {
    hash_token(normalized)
}

fn random_code() -> String {
    let mut rng = rand::thread_rng();
    let chars: String = (0..CODE_LEN)
        .map(|_| ALPHABET[rng.gen_range(0..ALPHABET.len())] as char)
        .collect();
    format!("{}-{}", &chars[..4], &chars[4..])
}

/// Issues a fresh code for `user_id`. Expired and used codes are pruned here, which replaces a cron job.
/// The user's earlier unused codes are dropped too, so only the newest code works.
pub async fn issue(db: &PgPool, user_id: Uuid) -> Result<DeviceCodeResponse, AppError> {
    sqlx::query("delete from device_codes where expires_at < now() or used_at is not null")
        .execute(db)
        .await?;
    sqlx::query("delete from device_codes where user_id = $1 and used_at is null")
        .bind(user_id)
        .execute(db)
        .await?;
    let code = random_code();
    let expires_at = Utc::now() + Duration::minutes(VALID_MINUTES);
    sqlx::query("insert into device_codes (code_hash, user_id, expires_at) values ($1, $2, $3)")
        .bind(code_hash(&normalize(&code)))
        .bind(user_id)
        .bind(expires_at)
        .execute(db)
        .await?;
    Ok(DeviceCodeResponse { code })
}

/// Marks the code used in one statement, so of two concurrent redeems only one gets the user back.
/// Unknown, expired and used codes share one error, so a guesser learns nothing about which it was.
pub async fn redeem(db: &PgPool, raw_code: &str) -> Result<VerifyResponse, AppError> {
    let normalized = normalize(raw_code);
    let consumed: Option<(Uuid,)> = sqlx::query_as(
        "update device_codes set used_at = now() \
         where code_hash = $1 and used_at is null and expires_at > now() returning user_id",
    )
    .bind(code_hash(&normalized))
    .fetch_optional(db)
    .await?;
    let (user_id,) = consumed.ok_or_else(invalid_code)?;
    open_session(db, user_id).await
}

fn invalid_code() -> AppError {
    AppError::api(
        StatusCode::BAD_REQUEST,
        "invalid_device_code",
        "That code is wrong, expired or already used. Create a new one on your signed-in device.",
    )
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn random_codes_use_the_alphabet_and_dash_shape() {
        for _ in 0..200 {
            let code = random_code();
            assert_eq!(code.len(), 9);
            assert_eq!(&code[4..5], "-");
            assert!(normalize(&code).bytes().all(|b| ALPHABET.contains(&b)));
            assert!(!code.contains(['0', 'O', '1', 'I']));
        }
    }

    #[test]
    fn normalize_ignores_case_dashes_and_spaces() {
        assert_eq!(normalize("abcd-2345"), "ABCD2345");
        assert_eq!(normalize(" AB CD-23 45 "), "ABCD2345");
    }
}
