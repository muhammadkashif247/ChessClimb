//! The BFF-to-API shared secret (spec 09). Every request except `/healthz` and the cron route must
//! carry `X-Api-Secret`, unless the configured secret is empty (dev and test).
use axum::{
    extract::{Request, State},
    http::Method,
    middleware::Next,
    response::{IntoResponse, Response},
};

use crate::{error::AppError, state::AppState};

/// Compares without an early exit on the first differing byte. A length mismatch returns at once.
pub fn ct_eq(a: &[u8], b: &[u8]) -> bool {
    a.len() == b.len() && a.iter().zip(b).fold(0u8, |acc, (x, y)| acc | (x ^ y)) == 0
}

/// Routes that are reached without the BFF: the health check and Vercel's cron.
fn is_open(method: &Method, path: &str) -> bool {
    *method == Method::GET && matches!(path, "/healthz" | "/v1/cron/daily")
}

pub async fn require_secret(State(state): State<AppState>, req: Request, next: Next) -> Response {
    let expected = state.cfg.api_shared_secret.as_bytes();
    if expected.is_empty() || is_open(req.method(), req.uri().path()) {
        return next.run(req).await;
    }
    let given = req.headers().get("x-api-secret").map(|v| v.as_bytes()).unwrap_or_default();
    if ct_eq(given, expected) {
        return next.run(req).await;
    }
    AppError::api(axum::http::StatusCode::UNAUTHORIZED, "bad_secret", "Missing or wrong X-Api-Secret.")
        .into_response()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn ct_eq_matches_only_identical_bytes() {
        assert!(ct_eq(b"abc", b"abc"));
        assert!(!ct_eq(b"abc", b"abd"));
        assert!(!ct_eq(b"abc", b"ab"));
        assert!(!ct_eq(b"", b"a"));
    }

    #[test]
    fn only_healthz_and_cron_are_open() {
        assert!(is_open(&Method::GET, "/healthz"));
        assert!(is_open(&Method::GET, "/v1/cron/daily"));
        assert!(!is_open(&Method::POST, "/healthz"));
        assert!(!is_open(&Method::GET, "/v1/me"));
    }
}
