//! The sync step keeps fetching months (newest first) while the time budget allows (spec 15).
mod common;
#[path = "training/seed.rs"]
mod seed;

use std::time::Duration;

use axum::http::StatusCode;
use chrono::{Datelike, Utc};
use common::chesscom::{game, month_path, requests_to};
use common::{call, env, env_with};
use serde_json::json;
use wiremock::{
    matchers::{method, path},
    Mock, MockServer, ResponseTemplate,
};

/// The month `back` months before the current UTC month, as (year, month).
fn month_back(back: i32) -> (i32, u32) {
    let now = Utc::now();
    let index = now.year() * 12 + now.month() as i32 - 1 - back;
    (index.div_euclid(12), index.rem_euclid(12) as u32 + 1)
}

/// Mocks three months (the current one and the two before it), the archive list, and the stats. Each month
/// answers after `delay` with one game.
async fn mount_round(server: &MockServer, delay: Duration) {
    let urls: Vec<String> = (0..3).rev().map(|back| format!("https://api.chess.com{}", month_path(month_back(back)))).collect();
    Mock::given(method("GET"))
        .and(path("/pub/player/kashifrb/games/archives"))
        .respond_with(ResponseTemplate::new(200).set_body_json(json!({"archives": urls})))
        .mount(server)
        .await;
    Mock::given(method("GET"))
        .and(path("/pub/player/kashifrb/stats"))
        .respond_with(ResponseTemplate::new(200).set_body_json(json!({"chess_rapid": {"last": {"rating": 488}}})))
        .mount(server)
        .await;
    for back in 0..3 {
        let end = Utc::now().timestamp() - 86_400 * (30 * back as i64 + 1);
        Mock::given(method("GET"))
            .and(path(month_path(month_back(back))))
            .respond_with(
                ResponseTemplate::new(200)
                    .set_delay(delay)
                    .set_body_json(json!({"games": [game(&format!("m{back}"), end)]})),
            )
            .mount(server)
            .await;
    }
}

/// The three round months requested so far, in the order the server saw them.
async fn months_in_request_order(server: &MockServer) -> Vec<String> {
    let months: Vec<String> = (0..3).map(|back| month_path(month_back(back))).collect();
    server
        .received_requests()
        .await
        .unwrap_or_default()
        .into_iter()
        .map(|r| r.url.path().to_string())
        .filter(|p| months.contains(p))
        .collect()
}

async fn new_user(pool: &sqlx::PgPool) -> uuid::Uuid {
    sqlx::query_scalar("insert into users (chesscom_player_id, username) values (4242, 'kashifrb') returning id")
        .fetch_one(pool)
        .await
        .unwrap()
}

#[tokio::test]
async fn months_are_fetched_newest_first_and_a_fast_step_stores_them_all() {
    let server = MockServer::start().await;
    // A huge budget, so a loaded machine cannot cut the step short before the three fast months.
    let t = env_with(&server.uri(), |cfg| cfg.sync_step_budget_ms = 600_000).await;
    mount_round(&server, Duration::ZERO).await;
    let user = new_user(&t.pool).await;
    let token = seed::sign_in(&t.pool, user, "fast-token").await;

    let (status, step) = call(&t.app, "POST", "/v1/sync/step", Some(&token), Some(json!({"start": true}))).await;
    assert_eq!(status, StatusCode::OK, "{step}");
    assert_eq!(step["done"], true, "three fast months fit in one step: {step}");
    assert_eq!(step["sync_state"]["months_done"], 3);

    let expected: Vec<String> = (0..3).map(|back| month_path(month_back(back))).collect();
    assert_eq!(months_in_request_order(&server).await, expected, "newest month first");
    assert_eq!(requests_to(&server, "/pub/player/kashifrb/stats").await.len(), 1, "stats are fetched once");
    let games: i64 = sqlx::query_scalar("select count(*) from games").fetch_one(&t.pool).await.unwrap();
    assert_eq!(games, 3);
}

#[tokio::test]
async fn a_slow_month_ends_the_step_early_and_the_rest_follow_in_later_steps() {
    let server = MockServer::start().await;
    let t = env_with(&server.uri(), |cfg| cfg.sync_step_budget_ms = 1_000).await;
    // Each month takes 600 ms, so after one month the next would not fit in the 1 s budget.
    mount_round(&server, Duration::from_millis(600)).await;
    let user = new_user(&t.pool).await;
    let token = seed::sign_in(&t.pool, user, "slow-token").await;

    let (_, step) = call(&t.app, "POST", "/v1/sync/step", Some(&token), Some(json!({"start": true}))).await;
    assert_eq!(step["sync_state"]["months_done"], 1, "the first month always runs, the second does not fit: {step}");
    assert_eq!(step["done"], false);
    assert!(requests_to(&server, "/pub/player/kashifrb/stats").await.is_empty(), "no stats before the last month");

    let (_, step) = call(&t.app, "POST", "/v1/sync/step", Some(&token), Some(json!({}))).await;
    assert_eq!(step["sync_state"]["months_done"], 2, "{step}");
    let (_, step) = call(&t.app, "POST", "/v1/sync/step", Some(&token), Some(json!({}))).await;
    assert_eq!(step["done"], true, "the last month finishes the round: {step}");
    assert_eq!(step["sync_state"]["status"], "done");
    assert_eq!(requests_to(&server, "/pub/player/kashifrb/stats").await.len(), 1, "stats are fetched once, at the end");
}

#[tokio::test]
async fn a_chesscom_limit_after_progress_keeps_the_progress() {
    let server = MockServer::start().await;
    let t = env(&server.uri()).await;
    // The second-newest month is rate limited on every attempt (the client retries with backoff first).
    Mock::given(method("GET"))
        .and(path(month_path(month_back(1))))
        .respond_with(ResponseTemplate::new(429))
        .mount(&server)
        .await;
    mount_round(&server, Duration::ZERO).await;
    let user = new_user(&t.pool).await;
    let token = seed::sign_in(&t.pool, user, "limit-token").await;

    let (status, step) = call(&t.app, "POST", "/v1/sync/step", Some(&token), Some(json!({"start": true}))).await;
    assert_eq!(status, StatusCode::OK, "{step}");
    assert_eq!(step["sync_state"]["status"], "syncing", "the round is not failed: {step}");
    assert_eq!(step["sync_state"]["months_done"], 1, "the month stored before the limit is kept: {step}");
    assert_eq!(step["done"], false);
}

#[tokio::test]
async fn a_round_begun_before_the_newest_first_walk_with_an_empty_cursor_still_stores_its_months() {
    let server = MockServer::start().await;
    let t = env_with(&server.uri(), |cfg| cfg.sync_step_budget_ms = 600_000).await;
    mount_round(&server, Duration::ZERO).await;
    let user = new_user(&t.pool).await;
    let token = seed::sign_in(&t.pool, user, "legacy-token").await;
    // A round as an older deploy left it: syncing, cursor "", the three months unfinished.
    sqlx::query("update users set sync_state = jsonb_build_object('status', 'syncing', 'months_done', 0, 'months_total', 3, 'cursor', '') where id = $1")
        .bind(user)
        .execute(&t.pool)
        .await
        .unwrap();
    for back in 0..3 {
        let url = format!("https://api.chess.com{}", month_path(month_back(back)));
        sqlx::query("insert into archives (user_id, url, complete) values ($1, $2, false)")
            .bind(user)
            .bind(url)
            .execute(&t.pool)
            .await
            .unwrap();
    }

    let (status, step) = call(&t.app, "POST", "/v1/sync/step", Some(&token), Some(json!({}))).await;
    assert_eq!(status, StatusCode::OK, "{step}");
    assert_eq!(step["sync_state"]["months_done"], 3, "the empty cursor reads as the start, so all months store: {step}");
    assert_eq!(step["done"], true, "{step}");
    let games: i64 = sqlx::query_scalar("select count(*) from games").fetch_one(&t.pool).await.unwrap();
    assert_eq!(games, 3);
}
