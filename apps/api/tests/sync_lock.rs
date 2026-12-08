//! The sync step's lock and error path: a step that finds the user locked reports busy and writes nothing,
//! and a failed month records `error` so that `start: true` recovers the round.
mod common;

use axum::http::StatusCode;
use common::chesscom::{game, month_path, previous_month};
use common::{call, env};
use serde_json::json;
use wiremock::{
    matchers::{method, path},
    Mock, MockServer, ResponseTemplate,
};

async fn mount_archives_and_stats(server: &MockServer) {
    let prev = previous_month();
    let prev_url = format!("https://api.chess.com{}", month_path(prev));
    let cur_url = format!("https://api.chess.com{}", month_path(current()));
    Mock::given(method("GET"))
        .and(path("/pub/player/kashifrb/games/archives"))
        .respond_with(ResponseTemplate::new(200).set_body_json(json!({"archives": [prev_url, cur_url]})))
        .mount(server)
        .await;
    Mock::given(method("GET"))
        .and(path("/pub/player/kashifrb/stats"))
        .respond_with(ResponseTemplate::new(200).set_body_json(json!({"chess_rapid": {"last": {"rating": 488}}})))
        .mount(server)
        .await;
}

fn current() -> (i32, u32) {
    use chrono::{Datelike, Utc};
    let now = Utc::now();
    (now.year(), now.month())
}

async fn mount_month(server: &MockServer, month: (i32, u32), body: serde_json::Value) {
    Mock::given(method("GET"))
        .and(path(month_path(month)))
        .respond_with(ResponseTemplate::new(200).set_body_json(body))
        .mount(server)
        .await;
}

async fn sync_status(pool: &sqlx::PgPool, user: uuid::Uuid) -> String {
    sqlx::query_scalar("select coalesce(sync_state->>'status', 'idle') from users where id = $1")
        .bind(user)
        .fetch_one(pool)
        .await
        .unwrap()
}

/// Stores a session for `user` and returns its bearer token.
async fn sign_in(pool: &sqlx::PgPool, user: uuid::Uuid, token: &str) -> String {
    sqlx::query("insert into sessions (token_hash, user_id, expires_at) values ($1, $2, now() + interval '1 day')")
        .bind(api::auth::codes::hash_token(token))
        .bind(user)
        .execute(pool)
        .await
        .unwrap();
    token.to_string()
}

/// The user the chess.com mocks describe. Inserted directly, so no sign-in or sync runs first.
async fn kashif(pool: &sqlx::PgPool) -> uuid::Uuid {
    sqlx::query_scalar(
        "insert into users (chesscom_player_id, username) values (4242, 'kashifrb') returning id",
    )
    .fetch_one(pool)
    .await
    .unwrap()
}

#[tokio::test]
async fn a_step_that_finds_the_user_locked_is_busy_and_writes_nothing() {
    let server = MockServer::start().await;
    let t = env(&server.uri()).await;
    mount_archives_and_stats(&server).await;
    let user = kashif(&t.pool).await;
    let token = sign_in(&t.pool, user, "busy-token").await;

    // Another session holds the user's sync lock.
    let mut holder = t.pool.acquire().await.unwrap();
    sqlx::query("select pg_advisory_lock(hashtext($1::text))")
        .bind(user)
        .execute(&mut *holder)
        .await
        .unwrap();

    let (status, step) = call(&t.app, "POST", "/v1/sync/step", Some(&token), Some(json!({"start": true}))).await;
    assert_eq!(status, StatusCode::OK, "{step}");
    assert_eq!(step["busy"], true);
    assert_eq!(step["done"], true, "the round has not started: the state is idle");
    assert_eq!(sync_status(&t.pool, user).await, "idle", "a busy step writes nothing");

    sqlx::query("select pg_advisory_unlock(hashtext($1::text))")
        .bind(user)
        .execute(&mut *holder)
        .await
        .unwrap();
    let (_, step) = call(&t.app, "POST", "/v1/sync/step", Some(&token), Some(json!({"start": true}))).await;
    assert_eq!(step["busy"], false, "once the lock is free the step runs");
    assert_eq!(step["sync_state"]["status"], "syncing");
}

#[tokio::test]
async fn a_failed_month_records_error_and_start_recovers_the_round() {
    let server = MockServer::start().await;
    let t = env(&server.uri()).await;
    mount_archives_and_stats(&server).await;
    let prev = previous_month();
    // The first fetch of the past month is not JSON; the next fetch is fine.
    Mock::given(method("GET"))
        .and(path(month_path(prev)))
        .respond_with(ResponseTemplate::new(200).set_body_string("not json"))
        .up_to_n_times(1)
        .mount(&server)
        .await;
    mount_month(&server, prev, json!({"games": [game("a1", chrono::Utc::now().timestamp() - 86_400 * 90)]})).await;
    mount_month(&server, current(), json!({"games": []})).await;
    let user = kashif(&t.pool).await;
    let token = sign_in(&t.pool, user, "error-token").await;

    let (status, step) = call(&t.app, "POST", "/v1/sync/step", Some(&token), Some(json!({"start": true}))).await;
    assert_eq!(status, StatusCode::OK, "{step}");
    assert_eq!(step["sync_state"]["status"], "error", "the failed month is reported, not a 500: {step}");
    assert_eq!(step["done"], true);
    assert_eq!(step["busy"], false);
    assert_eq!(sync_status(&t.pool, user).await, "error");

    let (_, step) = call(&t.app, "POST", "/v1/sync/step", Some(&token), Some(json!({"start": true}))).await;
    assert_eq!(step["sync_state"]["status"], "syncing", "start:true begins a new round: {step}");
    assert_eq!(step["sync_state"]["months_done"], 1);
    let (_, step) = call(&t.app, "POST", "/v1/sync/step", Some(&token), Some(json!({}))).await;
    assert_eq!(step["done"], true, "the round finishes: {step}");
    assert_eq!(step["sync_state"]["status"], "done");
}
