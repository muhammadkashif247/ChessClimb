//! `GET /v1/games/{id}/moves`: a game fetched live from its chess.com archive month, with nothing stored.
mod common;
#[path = "training/seed.rs"]
mod seed;

use axum::{
    body::Body,
    http::{header, HeaderMap, Request, StatusCode},
    Router,
};
use chrono::{DateTime, TimeZone, Utc};
use common::chesscom::{game, month_path, requests_to};
use common::{call, env};
use http_body_util::BodyExt;
use serde_json::{json, Value};
use sqlx::PgPool;
use tower::ServiceExt;
use uuid::Uuid;
use wiremock::{
    matchers::{method, path},
    Mock, MockServer, ResponseTemplate,
};

/// A game that ended on 10 March 2025 (UTC), so it lives in the 2025/03 archive month.
fn end_time() -> DateTime<Utc> {
    Utc.with_ymd_and_hms(2025, 3, 10, 12, 0, 0).unwrap()
}

/// The March 2025 month for `kashifrb`: the game `live1` and one other game.
async fn mount_march(server: &MockServer) {
    Mock::given(method("GET"))
        .and(path(month_path((2025, 3))))
        .respond_with(ResponseTemplate::new(200).set_body_json(json!({
            "games": [game("live1", end_time().timestamp()), game("other", end_time().timestamp())]
        })))
        .mount(server)
        .await;
}

/// A metadata-only games row, as stored for an older game: no PGN and no moves.
async fn insert_game(pool: &PgPool, user: Uuid, chesscom_uuid: &str, url: &str) -> Uuid {
    sqlx::query_scalar(
        "insert into games (user_id, chesscom_uuid, url, time_class, time_control, rules, rated, end_time, color, \
         my_rating, opp_rating, opp_username, result, my_result_code, opp_result_code, ply_count, analysis_status) \
         values ($1, $2, $3, 'rapid', '600+5', 'chess', true, $4, 'white', 941, 717, 'bob', 'win', 'win', \
         'resigned', 6, 'skipped') returning id",
    )
    .bind(user)
    .bind(chesscom_uuid)
    .bind(url)
    .bind(end_time())
    .fetch_one(pool)
    .await
    .expect("insert game")
}

async fn insert_user(pool: &PgPool, player_id: i64, username: &str) -> Uuid {
    sqlx::query_scalar("insert into users (chesscom_player_id, username) values ($1, $2) returning id")
        .bind(player_id)
        .bind(username)
        .fetch_one(pool)
        .await
        .expect("insert user")
}

#[tokio::test]
async fn returns_the_live_moves_and_stores_nothing() {
    let server = MockServer::start().await;
    let t = env(&server.uri()).await;
    let user = insert_user(&t.pool, 1, "kashifrb").await;
    let token = seed::sign_in(&t.pool, user, "live-token").await;
    let id = insert_game(&t.pool, user, "live1", "https://www.chess.com/game/live/live1").await;
    mount_march(&server).await;

    let (status, body): (StatusCode, Value) =
        call(&t.app, "GET", &format!("/v1/games/{id}/moves"), Some(&token), None).await;
    assert_eq!(status, StatusCode::OK, "{body}");
    assert_eq!(body["id"], id.to_string());
    assert_eq!(body["url"], "https://www.chess.com/game/live/live1");
    assert_eq!(body["color"], "white");
    assert_eq!(body["result"], "win");
    assert_eq!(body["end_time"], "2025-03-10T12:00:00Z");
    assert_eq!(body["white"], json!({"username": "KashifRB", "rating": 941}));
    assert_eq!(body["black"], json!({"username": "bob", "rating": 717}));
    assert_eq!(body["moves_uci"], json!(["e2e4", "e7e5", "g1f3", "b8c6", "f1c4", "f8c5"]));
    assert_eq!(body["clocks"], json!([595.0, 596.0, 590.0, 591.0, 580.0, 585.0]));

    // The archive is asked for without conditional headers, so a 304 can never hide the games.
    let requests = requests_to(&server, &month_path((2025, 3))).await;
    assert_eq!(requests.len(), 1);
    assert!(requests[0].headers.get("if-none-match").is_none());
    assert!(requests[0].headers.get("if-modified-since").is_none());

    let moves_null: bool = sqlx::query_scalar("select moves_uci is null from games where id = $1")
        .bind(id)
        .fetch_one(&t.pool)
        .await
        .unwrap();
    assert!(moves_null, "the live lookup must not store moves");
    let reviewed: bool = sqlx::query_scalar("select reviewed_at is not null from games where id = $1")
        .bind(id)
        .fetch_one(&t.pool)
        .await
        .unwrap();
    assert!(reviewed, "a served review sets reviewed_at for the goals");
}

#[tokio::test]
async fn another_users_game_is_not_found() {
    let server = MockServer::start().await;
    let t = env(&server.uri()).await;
    let owner = insert_user(&t.pool, 2, "owner").await;
    let id = insert_game(&t.pool, owner, "live1", "https://www.chess.com/game/live/live1").await;
    let intruder = insert_user(&t.pool, 3, "kashifrb").await;
    let token = seed::sign_in(&t.pool, intruder, "intruder-token").await;
    mount_march(&server).await;

    let (status, body) = call(&t.app, "GET", &format!("/v1/games/{id}/moves"), Some(&token), None).await;
    assert_eq!(status, StatusCode::NOT_FOUND, "{body}");
    assert_eq!(body["error"]["code"], "not_found");
}

#[tokio::test]
async fn a_game_missing_from_its_archive_month_is_not_found() {
    let server = MockServer::start().await;
    let t = env(&server.uri()).await;
    let user = insert_user(&t.pool, 1, "kashifrb").await;
    let token = seed::sign_in(&t.pool, user, "missing-token").await;
    let id = insert_game(&t.pool, user, "gone", "https://www.chess.com/game/live/gone").await;
    mount_march(&server).await;

    let (status, body) = call(&t.app, "GET", &format!("/v1/games/{id}/moves"), Some(&token), None).await;
    assert_eq!(status, StatusCode::NOT_FOUND, "{body}");
    assert_eq!(body["error"]["code"], "not_found");
}

#[tokio::test]
async fn a_non_standard_game_is_not_found() {
    let server = MockServer::start().await;
    let t = env(&server.uri()).await;
    let user = insert_user(&t.pool, 1, "kashifrb").await;
    let token = seed::sign_in(&t.pool, user, "variant-token").await;
    let id = insert_game(&t.pool, user, "live1", "https://www.chess.com/game/live/live1").await;
    sqlx::query("update games set rules = 'chess960' where id = $1").bind(id).execute(&t.pool).await.unwrap();
    mount_march(&server).await;

    let (status, body) = call(&t.app, "GET", &format!("/v1/games/{id}/moves"), Some(&token), None).await;
    assert_eq!(status, StatusCode::NOT_FOUND, "{body}");
    assert_eq!(body["error"]["code"], "not_found");
}

#[tokio::test]
async fn twenty_calls_a_minute_then_429() {
    let server = MockServer::start().await;
    let t = env(&server.uri()).await;
    let user = insert_user(&t.pool, 1, "kashifrb").await;
    let token = seed::sign_in(&t.pool, user, "limit-token").await;
    let id = insert_game(&t.pool, user, "live1", "https://www.chess.com/game/live/live1").await;
    mount_march(&server).await;
    let uri = format!("/v1/games/{id}/moves");

    for n in 1..=20 {
        let (status, headers, body) = get_from_ip(&t.app, &uri, &token, "192.0.2.60").await;
        assert_eq!(status, StatusCode::OK, "call {n}: {body}");
        assert_eq!(headers[header::CACHE_CONTROL], "private, max-age=3600");
    }
    let (status, _, body) = get_from_ip(&t.app, &uri, &token, "192.0.2.60").await;
    assert_eq!(status, StatusCode::TOO_MANY_REQUESTS, "{body}");
    assert_eq!(body["error"]["code"], "rate_limited");
}

/// One GET with an `x-client-ip`, so the limiter counts it against that address.
async fn get_from_ip(app: &Router, uri: &str, token: &str, ip: &str) -> (StatusCode, HeaderMap, Value) {
    let req = Request::builder()
        .method("GET")
        .uri(uri)
        .header("authorization", format!("Bearer {token}"))
        .header("x-client-ip", ip)
        .body(Body::empty())
        .unwrap();
    let resp = app.clone().oneshot(req).await.unwrap();
    let status = resp.status();
    let headers = resp.headers().clone();
    let bytes = resp.into_body().collect().await.unwrap().to_bytes();
    (status, headers, serde_json::from_slice(&bytes).unwrap_or(Value::Null))
}

#[tokio::test]
async fn chess_com_down_is_a_502_that_names_the_game_url() {
    let server = MockServer::start().await;
    let t = env(&server.uri()).await;
    let user = insert_user(&t.pool, 1, "kashifrb").await;
    let token = seed::sign_in(&t.pool, user, "down-token").await;
    let url = "https://www.chess.com/game/live/live1";
    let id = insert_game(&t.pool, user, "live1", url).await;
    // Every retry fails, so the client gives up after its backoff.
    Mock::given(method("GET"))
        .and(path(month_path((2025, 3))))
        .respond_with(ResponseTemplate::new(500))
        .mount(&server)
        .await;

    let (status, body) = call(&t.app, "GET", &format!("/v1/games/{id}/moves"), Some(&token), None).await;
    assert_eq!(status, StatusCode::BAD_GATEWAY, "{body}");
    assert_eq!(body["error"]["code"], "chesscom_unavailable");
    assert_eq!(body["error"]["url"], url);
}
