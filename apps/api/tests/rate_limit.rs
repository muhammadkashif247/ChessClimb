//! The auth limiter: 10 requests per minute per client IP, then 429 `rate_limited`.
mod common;

use axum::http::StatusCode;
use common::{call, env};
use serde_json::json;

#[tokio::test]
async fn auth_routes_allow_a_burst_of_ten_per_ip_then_answer_429() {
    let t = env("http://unused.invalid").await;
    // An invalid username is refused before any chess.com call, so the test needs no network.
    let body = json!({"username": "bad name!"});
    for _ in 0..10 {
        let (status, _) = call(&t.app, "POST", "/v1/auth/start", None, Some(body.clone())).await;
        assert_ne!(status, StatusCode::TOO_MANY_REQUESTS);
    }
    let (status, body) = call(&t.app, "POST", "/v1/auth/start", None, Some(body)).await;
    assert_eq!(status, StatusCode::TOO_MANY_REQUESTS, "{body}");
    assert_eq!(body["error"]["code"], "rate_limited");
}
