//! `GET /v1/cron/daily` (spec 09): `CRON_SECRET` bearer auth, then prune expired rows.
mod common;

use axum::http::StatusCode;
use common::{env_with, TestEnv};
use http_body_util::BodyExt;
use tower::ServiceExt;

async fn cron(t: &TestEnv, auth: Option<&str>) -> (StatusCode, serde_json::Value) {
    use axum::body::Body;
    let mut b = axum::http::Request::builder().method("GET").uri("/v1/cron/daily");
    if let Some(a) = auth {
        b = b.header("authorization", a);
    }
    let resp = t.app.clone().oneshot(b.body(Body::empty()).unwrap()).await.unwrap();
    let status = resp.status();
    let bytes = resp.into_body().collect().await.unwrap().to_bytes();
    (status, serde_json::from_slice(&bytes).unwrap_or(serde_json::Value::Null))
}

async fn count(t: &TestEnv, table: &str) -> i64 {
    sqlx::query_scalar(&format!("select count(*) from {table}")).fetch_one(&t.pool).await.unwrap()
}

#[tokio::test]
async fn wrong_or_missing_bearer_is_401() {
    let t = env_with("http://unused.invalid", |c| c.cron_secret = "cron-s".into()).await;
    assert_eq!(cron(&t, None).await.0, StatusCode::UNAUTHORIZED);
    assert_eq!(cron(&t, Some("Bearer nope")).await.0, StatusCode::UNAUTHORIZED);
    assert_eq!(cron(&t, Some("cron-s")).await.0, StatusCode::UNAUTHORIZED);
}

#[tokio::test]
async fn empty_cron_secret_always_refuses() {
    let t = env_with("http://unused.invalid", |_| {}).await;
    assert_eq!(cron(&t, Some("Bearer ")).await.0, StatusCode::UNAUTHORIZED);
    assert_eq!(cron(&t, None).await.0, StatusCode::UNAUTHORIZED);
}

#[tokio::test]
async fn right_bearer_prunes_only_expired_rows() {
    let t = env_with("http://unused.invalid", |c| c.cron_secret = "cron-s".into()).await;
    let user: uuid::Uuid = sqlx::query_scalar(
        "insert into users (chesscom_player_id, username) values (1, 'a') returning id",
    )
    .fetch_one(&t.pool)
    .await
    .unwrap();
    sqlx::query("insert into sessions (token_hash, user_id, expires_at) values ('\\x01', $1, now() - interval '1 minute'), ('\\x02', $1, now() + interval '1 day')")
        .bind(user)
        .execute(&t.pool)
        .await
        .unwrap();
    sqlx::query("insert into verifications (username, player_id, code, expires_at) values ('a', 1, 'x', now() - interval '1 minute'), ('a', 1, 'y', now() + interval '1 day')")
        .execute(&t.pool)
        .await
        .unwrap();
    sqlx::query("insert into auth_attempts (key, window_start, count) values ('old', now() - interval '2 days', 3), ('new', now() - interval '1 hour', 3)")
        .execute(&t.pool)
        .await
        .unwrap();

    let (status, body) = cron(&t, Some("Bearer cron-s")).await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(body, serde_json::json!({"ok": true}));
    assert_eq!(count(&t, "sessions").await, 1);
    assert_eq!(count(&t, "verifications").await, 1);
    assert_eq!(count(&t, "auth_attempts").await, 1);
}

#[tokio::test]
async fn old_puzzle_attempts_and_stale_active_runs_are_pruned() {
    let t = env_with("http://unused.invalid", |c| c.cron_secret = "cron-s".into()).await;
    let user: uuid::Uuid = sqlx::query_scalar(
        "insert into users (chesscom_player_id, username) values (2, 'b') returning id",
    )
    .fetch_one(&t.pool)
    .await
    .unwrap();
    sqlx::query(
        "insert into puzzle_attempts (user_id, puzzle_id, solved, ms, rating_before, rating_after, created_at) \
         values ($1, 'old', true, 1, 1500, 1500, now() - interval '91 days'), \
                ($1, 'recent', true, 1, 1500, 1500, now() - interval '89 days')",
    )
    .bind(user)
    .execute(&t.pool)
    .await
    .unwrap();
    let scenario: uuid::Uuid = sqlx::query_scalar(
        "insert into scenarios (user_id, game_id, ply, fen, theme, objective) \
         values ($1, gen_random_uuid(), 1, 'fen', 'convert', 'win') returning id",
    )
    .bind(user)
    .fetch_one(&t.pool)
    .await
    .unwrap();
    sqlx::query(
        "insert into scenario_runs (scenario_id, user_id, fen, engine_skill, status, created_at) values \
         ($1, $2, 'fen', 3, 'active', now() - interval '2 days'), \
         ($1, $2, 'fen', 3, 'active', now() - interval '1 hour'), \
         ($1, $2, 'fen', 3, 'passed', now() - interval '2 days')",
    )
    .bind(scenario)
    .bind(user)
    .execute(&t.pool)
    .await
    .unwrap();

    let (status, _) = cron(&t, Some("Bearer cron-s")).await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(count(&t, "puzzle_attempts").await, 1, "attempts older than 90 days go");
    assert_eq!(count(&t, "scenario_runs").await, 2, "only the stale active run goes");
}
