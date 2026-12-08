//! Sign-in, then the browser-driven sync: `POST /v1/sync/step` fetches one chess.com month per call.
mod common;
#[path = "training/seed.rs"]
mod seed;

use axum::http::StatusCode;
use chrono::{Datelike, Utc};
use common::chesscom::{game, month_path, previous_month, requests_to};
use common::{call, env};
use serde_json::json;
use wiremock::{
    matchers::{header, method, path},
    Mock, MockServer, ResponseTemplate,
};

/// Mocks the profile, the archives, the stats and the two months (a past month and the current one).
/// The current month answers 304 to a request that carries its ETag.
async fn mount_chesscom(server: &MockServer) -> ((i32, u32), (i32, u32)) {
    let prev = previous_month();
    let cur = {
        let now = Utc::now();
        (now.year(), now.month())
    };
    let prev_end = Utc::now().timestamp() - 90 * 86_400;
    let prev_url = format!("https://api.chess.com{}", month_path(prev));
    let cur_url = format!("https://api.chess.com{}", month_path(cur));
    Mock::given(method("GET"))
        .and(path("/pub/player/kashifrb/games/archives"))
        .respond_with(ResponseTemplate::new(200).set_body_json(json!({"archives": [prev_url, cur_url]})))
        .mount(server)
        .await;
    Mock::given(method("GET"))
        .and(path("/pub/player/kashifrb/stats"))
        .respond_with(ResponseTemplate::new(200).set_body_json(json!({
            "chess_rapid": {"last": {"rating": 488}}, "tactics": {"highest": {"rating": 1316}}
        })))
        .mount(server)
        .await;
    Mock::given(method("GET"))
        .and(path(month_path(prev)))
        .respond_with(
            ResponseTemplate::new(200)
                .insert_header("etag", "\"prev-1\"")
                .set_body_json(json!({"games": [game("a1", prev_end), game("a2", prev_end + 3600)]})),
        )
        .mount(server)
        .await;
    // The first request for the current month (no ETag yet) gets the body; later ones get 304.
    Mock::given(method("GET"))
        .and(path(month_path(cur)))
        .respond_with(
            ResponseTemplate::new(200)
                .insert_header("etag", "\"cur-1\"")
                .set_body_json(json!({"games": [game("c1", Utc::now().timestamp() - 600)]})),
        )
        .up_to_n_times(1)
        .mount(server)
        .await;
    Mock::given(method("GET"))
        .and(path(month_path(cur)))
        .and(header("if-none-match", "\"cur-1\""))
        .respond_with(ResponseTemplate::new(304))
        .mount(server)
        .await;
    (prev, cur)
}

#[tokio::test]
async fn sign_in_then_step_through_a_round_and_an_incremental_round() {
    let server = MockServer::start().await;
    let t = env(&server.uri()).await;
    let app = &t.app;

    // Profile: served twice without the code (start + first verify), then with it.
    Mock::given(method("GET"))
        .and(path("/pub/player/kashifrb"))
        .respond_with(ResponseTemplate::new(200).set_body_json(json!({
            "player_id": 4242, "username": "KashifRB", "avatar": "https://img.test/a.png", "location": ""
        })))
        .up_to_n_times(2)
        .mount(&server)
        .await;
    let (status, body) = call(app, "POST", "/v1/auth/start", None, Some(json!({"username": "KashifRB"}))).await;
    assert_eq!(status, StatusCode::OK, "{body}");
    let code = body["code"].as_str().unwrap().to_string();
    let verification_id = body["verification_id"].as_str().unwrap().to_string();
    let (status, body) = call(app, "POST", "/v1/auth/verify", None, Some(json!({"verification_id": verification_id}))).await;
    assert_eq!(status, StatusCode::BAD_REQUEST);
    assert_eq!(body["error"]["code"], "code_not_found");

    Mock::given(method("GET"))
        .and(path("/pub/player/kashifrb"))
        .respond_with(ResponseTemplate::new(200).set_body_json(json!({
            "player_id": 4242, "username": "KashifRB", "avatar": "https://img.test/a.png",
            "location": format!("Chess climber {code}")
        })))
        .mount(&server)
        .await;
    let (status, body) = call(app, "POST", "/v1/auth/verify", None, Some(json!({"verification_id": verification_id}))).await;
    assert_eq!(status, StatusCode::OK, "{body}");
    let token = body["token"].as_str().unwrap().to_string();
    assert_eq!(body["user"]["sync_state"]["status"], "idle", "sign-in no longer starts a sync");

    // The old endpoint is gone.
    let (status, _) = call(app, "POST", "/v1/sync", Some(&token), None).await;
    assert_eq!(status, StatusCode::NOT_FOUND);

    let (prev, cur) = mount_chesscom(&server).await;

    // Round one. The first step starts it and fetches the past month; the second fetches the current
    // month and finishes the round.
    let (status, step) = call(app, "POST", "/v1/sync/step", Some(&token), Some(json!({"start": true}))).await;
    assert_eq!(status, StatusCode::OK, "{step}");
    assert_eq!(step["sync_state"]["status"], "syncing");
    assert_eq!((step["sync_state"]["months_done"].as_i64(), step["sync_state"]["months_total"].as_i64()), (Some(1), Some(2)));
    assert_eq!(step["done"], false);
    assert_eq!(step["busy"], false);

    let (status, step) = call(app, "POST", "/v1/sync/step", Some(&token), Some(json!({}))).await;
    assert_eq!(status, StatusCode::OK, "{step}");
    assert_eq!(step["done"], true);
    assert_eq!(step["sync_state"]["status"], "done");

    let (status, me) = call(app, "GET", "/v1/me", Some(&token), None).await;
    assert_eq!(status, StatusCode::OK, "{me}");
    assert_eq!(me["game_rating"], 488);
    assert_eq!(me["primary_time_class"], "rapid");
    assert_eq!(me["puzzle_rating"], 1316.0);
    assert_eq!(me["sync_state"]["games_total"], 3);
    assert!(me["last_synced_at"].is_string());

    let archives: Vec<(String, bool)> = sqlx::query_as("select url, complete from archives order by url")
        .fetch_all(&t.pool)
        .await
        .unwrap();
    assert_eq!(archives.len(), 2);
    assert!(archives[0].1, "a past month is complete");
    assert!(!archives[1].1, "the current month is not complete");
    let queued_analysis: i64 = sqlx::query_scalar("select count(*) from games where analysis_status = 'queued'")
        .fetch_one(&t.pool)
        .await
        .unwrap();
    assert_eq!(queued_analysis, 3, "the finished round marks the chess games for analysis");

    // Round two (incremental): the past month is skipped, the current month sends If-None-Match. The guard
    // ignores a start within minutes of the last round, so age the round's timestamps first.
    sqlx::query("update users set last_synced_at = now() - interval '10 minutes', sync_started_at = now() - interval '10 minutes'")
        .execute(&t.pool)
        .await
        .unwrap();
    let (status, step) = call(app, "POST", "/v1/sync/step", Some(&token), Some(json!({"start": true}))).await;
    assert_eq!(status, StatusCode::OK, "{step}");
    assert_eq!(step["done"], true, "only the current month was left, and it answered 304: {step}");
    let games: i64 = sqlx::query_scalar("select count(*) from games").fetch_one(&t.pool).await.unwrap();
    assert_eq!(games, 3, "the 304 must not duplicate games");
    assert_eq!(requests_to(&server, &month_path(prev)).await.len(), 1, "past month fetched once");
    let cur_requests = requests_to(&server, &month_path(cur)).await;
    assert_eq!(cur_requests.len(), 2);
    assert!(cur_requests[1].headers.get("if-none-match").is_some());

    // Status and insights. Nothing is analysed yet, so the weakness profile is not ready.
    let (status, sync_status) = call(app, "GET", "/v1/sync/status", Some(&token), None).await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(sync_status["analysis"]["total"], 3);
    assert_eq!(sync_status["analysis"]["background_remaining"], 0);
    let (status, insights) = call(app, "GET", "/v1/insights", Some(&token), None).await;
    assert_eq!(status, StatusCode::OK, "{insights}");
    assert_eq!(insights["all_games"]["games_total"], 3);
    assert_eq!(insights["all_games"]["by_time_class"]["rapid"]["win"], 3);
    assert_eq!(insights["all_games"]["by_color"]["white"]["win"], 3);
    assert_eq!(insights["all_games"]["openings"][0]["name"], "Italian Game Giuoco Piano");
    assert!(insights["weakness"].is_null());

    // Auth: sessions are required, and logout revokes the token.
    let (status, _) = call(app, "GET", "/v1/me", None, None).await;
    assert_eq!(status, StatusCode::UNAUTHORIZED);
    let (status, _) = call(app, "POST", "/v1/auth/logout", Some(&token), None).await;
    assert_eq!(status, StatusCode::NO_CONTENT);
    let (status, _) = call(app, "GET", "/v1/me", Some(&token), None).await;
    assert_eq!(status, StatusCode::UNAUTHORIZED);

    let (status, health) = call(app, "GET", "/healthz", None, None).await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(health, json!({"ok": true, "db": true}));
}

#[tokio::test]
async fn a_step_without_a_round_is_idle_and_a_bad_body_is_400() {
    let server = MockServer::start().await;
    let t = env(&server.uri()).await;
    let user: uuid::Uuid = sqlx::query_scalar(
        "insert into users (chesscom_player_id, username) values (9, 'idle') returning id",
    )
    .fetch_one(&t.pool)
    .await
    .unwrap();
    let token = seed::sign_in(&t.pool, user, "idle-token").await;

    let (status, step) = call(&t.app, "POST", "/v1/sync/step", Some(&token), None).await;
    assert_eq!(status, StatusCode::OK, "{step}");
    assert_eq!(step["done"], true, "no round running: nothing to do");
    assert_eq!(step["busy"], false);

    let (status, body) = call(&t.app, "POST", "/v1/sync/step", Some(&token), Some(json!({"start": "yes"}))).await;
    assert_eq!(status, StatusCode::BAD_REQUEST, "{body}");
    assert_eq!(body["error"]["code"], "bad_body");
}
