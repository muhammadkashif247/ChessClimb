//! The daily cron (spec 09): prune expired sessions and verifications, and `auth_attempts` older than a day.
//! It also keeps the free-tier tables small: puzzle attempts older than 90 days, and scenario runs left
//! active for over a day.
use axum::http::HeaderMap;
use sqlx::PgPool;

use crate::auth::secret::ct_eq;

/// `Authorization: Bearer <CRON_SECRET>`, compared in constant time. An empty secret never matches.
pub fn bearer_ok(headers: &HeaderMap, secret: &str) -> bool {
    if secret.is_empty() {
        return false;
    }
    let expected = format!("Bearer {secret}");
    let given = headers.get("authorization").map(|v| v.as_bytes()).unwrap_or_default();
    ct_eq(given, expected.as_bytes())
}

pub async fn prune(db: &PgPool) -> Result<(), sqlx::Error> {
    sqlx::query("delete from sessions where expires_at < now()").execute(db).await?;
    sqlx::query("delete from verifications where expires_at < now()").execute(db).await?;
    sqlx::query("delete from auth_attempts where window_start < now() - interval '1 day'")
        .execute(db)
        .await?;
    sqlx::query("delete from puzzle_attempts where created_at < now() - interval '90 days'")
        .execute(db)
        .await?;
    sqlx::query("delete from scenario_runs where status = 'active' and created_at < now() - interval '1 day'")
        .execute(db)
        .await?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn with_auth(value: &str) -> HeaderMap {
        let mut h = HeaderMap::new();
        h.insert("authorization", value.parse().unwrap());
        h
    }

    #[test]
    fn bearer_must_match_the_secret_exactly() {
        assert!(bearer_ok(&with_auth("Bearer s3"), "s3"));
        assert!(!bearer_ok(&with_auth("Bearer s4"), "s3"));
        assert!(!bearer_ok(&with_auth("s3"), "s3"));
        assert!(!bearer_ok(&HeaderMap::new(), "s3"));
    }

    #[test]
    fn empty_secret_always_refuses() {
        assert!(!bearer_ok(&with_auth("Bearer "), ""));
        assert!(!bearer_ok(&HeaderMap::new(), ""));
    }
}
