//! The auth limiter (spec 09): per client IP and endpoint per minute (start 10, verify 30), then 429.
mod common;

use axum::http::StatusCode;
use common::{call, env};
use serde_json::json;

#[tokio::test]
async fn auth_routes_allow_ten_per_minute_then_answer_429() {
    let t = env("http://unused.invalid").await;
    // A username that is not a chess.com player is refused before any network call past the limiter.
    let body = json!({"username": "bad name!"});
    let headers = [("x-client-ip", "192.0.2.50")];
    for _ in 0..10 {
        let (status, _) = post_json(&t.app, "/v1/auth/start", &headers, body.clone()).await;
        assert_ne!(status, StatusCode::TOO_MANY_REQUESTS);
    }
    let (status, body) = post_json(&t.app, "/v1/auth/start", &headers, body).await;
    assert_eq!(status, StatusCode::TOO_MANY_REQUESTS, "{body}");
    assert_eq!(body["error"]["code"], "rate_limited");
}

#[tokio::test]
async fn verify_has_its_own_budget_of_thirty_per_ip() {
    let t = env("http://unused.invalid").await;
    // Fill this minute's window for one IP directly, so the test does not depend on timing.
    seed(&t.pool, "verify:203.0.113.9", 30).await;
    let verify = json!({"verification_id": "00000000-0000-0000-0000-000000000000"});
    let (status, body) = post_verify(&t.app, &[("x-client-ip", "203.0.113.9")], verify.clone()).await;
    assert_eq!(status, StatusCode::TOO_MANY_REQUESTS, "{body}");
    assert_eq!(body["error"]["code"], "rate_limited");

    // A different IP has its own window and reaches the handler (unknown verification: 404).
    let (status, _) = post_verify(&t.app, &[("x-client-ip", "198.51.100.4")], verify).await;
    assert_eq!(status, StatusCode::NOT_FOUND);
}

#[tokio::test]
async fn x_client_ip_wins_over_forwarded_for() {
    let t = env("http://unused.invalid").await;
    seed(&t.pool, "verify:203.0.113.9", 30).await;
    let verify = json!({"verification_id": "00000000-0000-0000-0000-000000000000"});

    // The limited IP is in x-client-ip, so the XFF hop (a fresh IP) does not help.
    let (status, _) = post_verify(
        &t.app,
        &[("x-client-ip", "203.0.113.9"), ("x-forwarded-for", "198.51.100.4")],
        verify.clone(),
    )
    .await;
    assert_eq!(status, StatusCode::TOO_MANY_REQUESTS);

    // The fresh IP is in x-client-ip, so the XFF hop (the limited IP) is ignored.
    let (status, _) = post_verify(
        &t.app,
        &[("x-client-ip", "198.51.100.4"), ("x-forwarded-for", "203.0.113.9")],
        verify,
    )
    .await;
    assert_eq!(status, StatusCode::NOT_FOUND);
}

#[tokio::test]
async fn invalid_x_client_ip_is_ignored() {
    let t = env("http://unused.invalid").await;
    seed(&t.pool, "verify:203.0.113.9", 30).await;
    let verify = json!({"verification_id": "00000000-0000-0000-0000-000000000000"});

    // Not an IP, so the XFF hop is used and the request is limited.
    let (status, _) = post_verify(
        &t.app,
        &[("x-client-ip", "not-an-ip"), ("x-forwarded-for", "203.0.113.9")],
        verify,
    )
    .await;
    assert_eq!(status, StatusCode::TOO_MANY_REQUESTS);
}

#[tokio::test]
async fn no_valid_ip_skips_the_limiter() {
    let t = env("http://unused.invalid").await;
    // A shared "unknown" bucket at its limit must not affect requests without a valid IP.
    seed(&t.pool, "unknown", 99).await;
    let verify = json!({"verification_id": "00000000-0000-0000-0000-000000000000"});

    let (status, _) = post_verify(&t.app, &[], verify.clone()).await;
    assert_eq!(status, StatusCode::NOT_FOUND);
    let (status, _) = post_verify(&t.app, &[("x-client-ip", "unknown")], verify).await;
    assert_eq!(status, StatusCode::NOT_FOUND);
}

#[tokio::test]
async fn logout_is_not_rate_limited() {
    let t = env("http://unused.invalid").await;
    seed(&t.pool, "unknown", 99).await;
    let (status, _) = call(&t.app, "POST", "/v1/auth/logout", None, None).await;
    assert_eq!(status, StatusCode::UNAUTHORIZED);
}

async fn seed(pool: &sqlx::PgPool, key: &str, count: i32) {
    sqlx::query("insert into auth_attempts (key, window_start, count) values ($1, date_trunc('minute', now()), $2)")
        .bind(key)
        .bind(count)
        .execute(pool)
        .await
        .unwrap();
}

async fn post_verify(
    app: &axum::Router,
    headers: &[(&str, &str)],
    body: serde_json::Value,
) -> (StatusCode, serde_json::Value) {
    post_json(app, "/v1/auth/verify", headers, body).await
}

async fn post_json(
    app: &axum::Router,
    uri: &str,
    headers: &[(&str, &str)],
    body: serde_json::Value,
) -> (StatusCode, serde_json::Value) {
    use axum::body::Body;
    use http_body_util::BodyExt;
    use tower::ServiceExt;
    let mut builder = axum::http::Request::builder()
        .method("POST")
        .uri(uri)
        .header("content-type", "application/json");
    for (name, value) in headers {
        builder = builder.header(*name, *value);
    }
    let req = builder.body(Body::from(body.to_string())).unwrap();
    let resp = app.clone().oneshot(req).await.unwrap();
    let status = resp.status();
    let bytes = resp.into_body().collect().await.unwrap().to_bytes();
    (status, serde_json::from_slice(&bytes).unwrap_or(serde_json::Value::Null))
}
