//! Queue items carry the opponent's name and the game's end time, for the analyser panel's labels.
mod common;
#[path = "training/seed.rs"]
mod seed;

use axum::http::StatusCode;
use chrono::{DateTime, Datelike, Utc};
use common::call;
use common::chesscom::{game, month_path};
use common::env;
use serde_json::json;
use wiremock::{
    matchers::{method, path},
    Mock, MockServer, ResponseTemplate,
};

#[tokio::test]
async fn queue_items_carry_the_opponent_and_the_end_time() {
    let server = MockServer::start().await;
    let t = env(&server.uri()).await;
    let now = Utc::now();
    let month = (now.year(), now.month());
    let end = now.timestamp() - 600;
    let cur_url = format!("https://api.chess.com{}", month_path(month));
    Mock::given(method("GET"))
        .and(path("/pub/player/kashifrb/games/archives"))
        .respond_with(ResponseTemplate::new(200).set_body_json(json!({"archives": [cur_url]})))
        .mount(&server)
        .await;
    Mock::given(method("GET"))
        .and(path("/pub/player/kashifrb/stats"))
        .respond_with(ResponseTemplate::new(200).set_body_json(json!({"chess_rapid": {"last": {"rating": 488}}})))
        .mount(&server)
        .await;
    Mock::given(method("GET"))
        .and(path(month_path(month)))
        .respond_with(ResponseTemplate::new(200).set_body_json(json!({"games": [game("q1", end)]})))
        .mount(&server)
        .await;
    let user: uuid::Uuid = sqlx::query_scalar(
        "insert into users (chesscom_player_id, username) values (4242, 'kashifrb') returning id",
    )
    .fetch_one(&t.pool)
    .await
    .unwrap();
    let token = seed::sign_in(&t.pool, user, "queue-token").await;
    let (_, step) = call(&t.app, "POST", "/v1/sync/step", Some(&token), Some(json!({"start": true}))).await;
    assert_eq!(step["done"], true, "{step}");

    let (status, queue) = call(&t.app, "GET", "/v1/analysis/queue?n=3", Some(&token), None).await;
    assert_eq!(status, StatusCode::OK, "{queue}");
    let item = &queue["items"][0];
    assert_eq!(item["opp_username"], "bob", "{queue}");
    let end_time = DateTime::parse_from_rfc3339(item["end_time"].as_str().expect("end_time is a string")).unwrap();
    assert_eq!(end_time.timestamp(), end);
}
