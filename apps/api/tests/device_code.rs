//! Sign in on another device (device codes) and the sliding session expiry.
mod common;

use api::auth::{
    codes::{hash_token, session_token},
    device::normalize,
};
use axum::{
    body::Body,
    http::{Request, StatusCode},
    Router,
};
use chrono::{DateTime, Utc};
use common::{call, env, TestEnv};
use http_body_util::BodyExt;
use serde_json::{json, Value};
use sqlx::PgPool;
use tower::ServiceExt;
use uuid::Uuid;

async fn user(pool: &PgPool, player_id: i64) -> Uuid {
    sqlx::query_scalar("insert into users (chesscom_player_id, username) values ($1, 'kashifrb') returning id")
        .bind(player_id)
        .fetch_one(pool)
        .await
        .unwrap()
}

/// A session for `user` with `days_left` days until it expires. Returns the bearer token.
async fn session(pool: &PgPool, user: Uuid, days_left: i32) -> String {
    let token = session_token();
    sqlx::query(
        "insert into sessions (token_hash, user_id, expires_at) values ($1, $2, now() + make_interval(days => $3))",
    )
    .bind(hash_token(&token))
    .bind(user)
    .bind(days_left)
    .execute(pool)
    .await
    .unwrap();
    token
}

async fn issue(t: &TestEnv, token: &str) -> String {
    let (status, body) = call(&t.app, "POST", "/v1/auth/device-code", Some(token), None).await;
    assert_eq!(status, StatusCode::OK, "{body}");
    body["code"].as_str().unwrap().to_string()
}

async fn redeem(t: &TestEnv, code: &str) -> (StatusCode, Value) {
    call(&t.app, "POST", "/v1/auth/device-code/redeem", None, Some(json!({"code": code}))).await
}

async fn expires_at(pool: &PgPool, token: &str) -> DateTime<Utc> {
    sqlx::query_scalar("select expires_at from sessions where token_hash = $1")
        .bind(hash_token(token))
        .fetch_one(pool)
        .await
        .unwrap()
}

#[tokio::test]
async fn issue_needs_a_session() {
    let t = env("http://unused.invalid").await;
    let (status, body) = call(&t.app, "POST", "/v1/auth/device-code", None, None).await;
    assert_eq!(status, StatusCode::UNAUTHORIZED, "{body}");
}

#[tokio::test]
async fn code_is_shaped_stored_hashed_and_redeems_once_into_a_working_session() {
    let t = env("http://unused.invalid").await;
    let owner = user(&t.pool, 1).await;
    let token = session(&t.pool, owner, 30).await;

    let code = issue(&t, &token).await;
    assert_eq!(code.len(), 9);
    assert_eq!(&code[4..5], "-");
    let stored: i64 = sqlx::query_scalar("select count(*) from device_codes where code_hash = $1")
        .bind(hash_token(&normalize(&code)))
        .fetch_one(&t.pool)
        .await
        .unwrap();
    assert_eq!(stored, 1, "the code is stored under its hash");

    // Lowercase, no dash: the same code.
    let typed = code.replace('-', "").to_lowercase();
    let (status, body) = redeem(&t, &typed).await;
    assert_eq!(status, StatusCode::OK, "{body}");
    assert_eq!(body["user"]["id"], owner.to_string());
    let new_token = body["token"].as_str().unwrap().to_string();

    let (status, me) = call(&t.app, "GET", "/v1/me", Some(&new_token), None).await;
    assert_eq!(status, StatusCode::OK, "{me}");
    assert_eq!(me["id"], owner.to_string());

    let (status, body) = redeem(&t, &typed).await;
    assert_eq!(status, StatusCode::BAD_REQUEST, "{body}");
    assert_eq!(body["error"]["code"], "invalid_device_code");
}

#[tokio::test]
async fn expired_and_unknown_codes_fail() {
    let t = env("http://unused.invalid").await;
    let owner = user(&t.pool, 2).await;
    sqlx::query("insert into device_codes (code_hash, user_id, expires_at) values ($1, $2, now() - interval '1 minute')")
        .bind(hash_token(&normalize("ABCD-2345")))
        .bind(owner)
        .execute(&t.pool)
        .await
        .unwrap();

    let (status, body) = redeem(&t, "ABCD-2345").await;
    assert_eq!(status, StatusCode::BAD_REQUEST, "{body}");
    assert_eq!(body["error"]["code"], "invalid_device_code");

    let (status, _) = redeem(&t, "ZZZZ-ZZZZ").await;
    assert_eq!(status, StatusCode::BAD_REQUEST);
}

#[tokio::test]
async fn issuing_prunes_expired_and_used_codes() {
    let t = env("http://unused.invalid").await;
    let owner = user(&t.pool, 3).await;
    let token = session(&t.pool, owner, 30).await;
    sqlx::query(
        "insert into device_codes (code_hash, user_id, expires_at, used_at) values \
         ($1, $3, now() - interval '1 minute', null), ($2, $3, now() + interval '5 minutes', now())",
    )
    .bind(hash_token("OLD1"))
    .bind(hash_token("USED"))
    .bind(owner)
    .execute(&t.pool)
    .await
    .unwrap();

    issue(&t, &token).await;
    let left: i64 = sqlx::query_scalar("select count(*) from device_codes where code_hash in ($1, $2)")
        .bind(hash_token("OLD1"))
        .bind(hash_token("USED"))
        .fetch_one(&t.pool)
        .await
        .unwrap();
    assert_eq!(left, 0);
}

/// Redeem from `ip` with a code that does not exist, so only the limiter decides the outcome.
async fn redeem_from(t: &TestEnv, ip: &str) -> (StatusCode, Value) {
    let req = Request::builder()
        .method("POST")
        .uri("/v1/auth/device-code/redeem")
        .header("content-type", "application/json")
        .header("x-client-ip", ip)
        .body(Body::from(json!({"code": "ABCD-2345"}).to_string()))
        .unwrap();
    send(&t.app, req).await
}

#[tokio::test]
async fn issuing_again_invalidates_the_earlier_unused_code() {
    let t = env("http://unused.invalid").await;
    let owner = user(&t.pool, 6).await;
    let token = session(&t.pool, owner, 30).await;
    let first = issue(&t, &token).await;
    let second = issue(&t, &token).await;

    let (status, body) = redeem(&t, &first).await;
    assert_eq!(status, StatusCode::BAD_REQUEST, "{body}");
    let (status, body) = redeem(&t, &second).await;
    assert_eq!(status, StatusCode::OK, "{body}");
}

#[tokio::test]
async fn redeem_has_its_own_rate_limit_apart_from_verify() {
    let t = env("http://unused.invalid").await;
    sqlx::query("insert into auth_attempts (key, window_start, count) values ('verify:203.0.113.9', date_trunc('minute', now()), 30)")
        .execute(&t.pool)
        .await
        .unwrap();
    let (status, body) = redeem_from(&t, "203.0.113.9").await;
    assert_eq!(status, StatusCode::BAD_REQUEST, "a full verify bucket does not block redeem: {body}");

    sqlx::query("insert into auth_attempts (key, window_start, count) values ('redeem:203.0.113.10', date_trunc('minute', now()), 30)")
        .execute(&t.pool)
        .await
        .unwrap();
    let (status, body) = redeem_from(&t, "203.0.113.10").await;
    assert_eq!(status, StatusCode::TOO_MANY_REQUESTS, "{body}");
    assert_eq!(body["error"]["code"], "rate_limited");
}

#[tokio::test]
async fn session_with_under_fifteen_days_left_slides_to_thirty() {
    let t = env("http://unused.invalid").await;
    let owner = user(&t.pool, 4).await;
    let token = session(&t.pool, owner, 5).await;
    let before = expires_at(&t.pool, &token).await;

    let (status, _) = call(&t.app, "GET", "/v1/me", Some(&token), None).await;
    assert_eq!(status, StatusCode::OK);
    let after = expires_at(&t.pool, &token).await;
    assert!(after > before, "the session was extended");
    assert!(after > Utc::now() + chrono::Duration::days(29), "extended to about 30 days");
}

#[tokio::test]
async fn session_with_more_than_fifteen_days_left_is_unchanged() {
    let t = env("http://unused.invalid").await;
    let owner = user(&t.pool, 5).await;
    let token = session(&t.pool, owner, 20).await;
    let before = expires_at(&t.pool, &token).await;

    let (status, _) = call(&t.app, "GET", "/v1/me", Some(&token), None).await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(expires_at(&t.pool, &token).await, before);
}

async fn send(app: &Router, req: Request<Body>) -> (StatusCode, Value) {
    let resp = app.clone().oneshot(req).await.unwrap();
    let status = resp.status();
    let bytes = resp.into_body().collect().await.unwrap().to_bytes();
    (status, serde_json::from_slice(&bytes).unwrap_or(Value::Null))
}
