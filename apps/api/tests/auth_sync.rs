mod common;

use api::jobs;
use axum::http::StatusCode;
use chrono::{Datelike, Utc};
use common::chesscom::{game, month_path, previous_month, requests_to};
use common::{call, env};
use serde_json::json;
use wiremock::{
    matchers::{header, method, path},
    Mock, MockServer, ResponseTemplate,
};

#[tokio::test]
async fn sign_in_then_full_and_incremental_sync() {
    let server = MockServer::start().await;
    let t = env(&server.uri()).await;
    let app = &t.app;
    let prev = previous_month();
    let cur = {
        let now = Utc::now();
        (now.year(), now.month())
    };
    let prev_end = Utc::now().timestamp() - 90 * 86_400;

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
    assert!(code.starts_with("climb-") && code.len() == 12, "code {code}");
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
    assert_eq!(body["user"]["username"], "kashifrb");
    assert_eq!(body["user"]["sync_state"]["status"], "idle");

    let stored_player: i64 = sqlx::query_scalar("select chesscom_player_id from users")
        .fetch_one(&t.pool)
        .await
        .unwrap();
    assert_eq!(stored_player, 4242, "user is keyed by the chess.com player id");

    // Archives: absolute URLs, so the origin must be rewritten to the mock server.
    let prev_url = format!("https://api.chess.com{}", month_path(prev));
    let cur_url = format!("https://api.chess.com{}", month_path(cur));
    Mock::given(method("GET"))
        .and(path("/pub/player/kashifrb/games/archives"))
        .respond_with(ResponseTemplate::new(200).set_body_json(json!({"archives": [prev_url, cur_url]})))
        .mount(&server)
        .await;
    Mock::given(method("GET"))
        .and(path("/pub/player/kashifrb/stats"))
        .respond_with(ResponseTemplate::new(200).set_body_json(json!({
            "chess_rapid": {"last": {"rating": 488}}, "tactics": {"highest": {"rating": 1316}}
        })))
        .mount(&server)
        .await;
    Mock::given(method("GET"))
        .and(path(month_path(prev)))
        .respond_with(
            ResponseTemplate::new(200)
                .insert_header("etag", "\"prev-1\"")
                .set_body_json(json!({"games": [game("a1", prev_end), game("a2", prev_end + 3600)]})),
        )
        .mount(&server)
        .await;
    // Current month: first a full body with an ETag, then 304 for any request carrying that ETag.
    Mock::given(method("GET"))
        .and(path(month_path(cur)))
        .respond_with(
            ResponseTemplate::new(200)
                .insert_header("etag", "\"cur-1\"")
                .set_body_json(json!({"games": [game("c1", Utc::now().timestamp() - 600)]})),
        )
        .up_to_n_times(1)
        .mount(&server)
        .await;
    Mock::given(method("GET"))
        .and(path(month_path(cur)))
        .and(header("if-none-match", "\"cur-1\""))
        .respond_with(ResponseTemplate::new(304))
        .mount(&server)
        .await;

    // Full sync: the sync_full job is queued by sign-in.
    let queued: i64 = sqlx::query_scalar("select count(*) from jobs where kind = 'sync_full'")
        .fetch_one(&t.pool)
        .await
        .unwrap();
    assert_eq!(queued, 1);
    run_all_jobs(&t.state).await;

    let (status, me) = call(app, "GET", "/v1/me", Some(&token), None).await;
    assert_eq!(status, StatusCode::OK, "{me}");
    assert_eq!(me["game_rating"], 488);
    assert_eq!(me["primary_time_class"], "rapid");
    assert_eq!(me["puzzle_rating"], 1316.0);
    assert_eq!(me["sync_state"]["status"], "done");
    assert_eq!(me["sync_state"]["games_total"], 3);

    let archives: Vec<(String, bool)> = sqlx::query_as("select url, complete from archives order by url")
        .fetch_all(&t.pool)
        .await
        .unwrap();
    assert_eq!(archives.len(), 2);
    assert!(archives[0].1, "a past month is complete");
    assert!(!archives[1].1, "the current month is not complete");

    // Incremental sync: the past month is skipped and the current month sends If-None-Match.
    let (status, body) = call(app, "POST", "/v1/sync", Some(&token), None).await;
    assert_eq!(status, StatusCode::ACCEPTED, "{body}");
    run_all_jobs(&t.state).await;

    let games: i64 = sqlx::query_scalar("select count(*) from games")
        .fetch_one(&t.pool)
        .await
        .unwrap();
    assert_eq!(games, 3, "the 304 must not duplicate games");
    assert_eq!(requests_to(&server, &month_path(prev)).await.len(), 1, "past month fetched once");
    let cur_requests = requests_to(&server, &month_path(cur)).await;
    assert_eq!(cur_requests.len(), 2);
    assert!(cur_requests[1].headers.get("if-none-match").is_some());

    // Status, insights and the stats profile.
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
    // W2: the analysed games now build the weakness profile.
    assert_eq!(insights["weakness"]["games"], 3);

    // Auth: sessions are required, and logout revokes the token.
    let (status, _) = call(app, "GET", "/v1/me", None, None).await;
    assert_eq!(status, StatusCode::UNAUTHORIZED);
    let (status, _) = call(app, "POST", "/v1/auth/logout", Some(&token), None).await;
    assert_eq!(status, StatusCode::NO_CONTENT);
    let (status, _) = call(app, "GET", "/v1/me", Some(&token), None).await;
    assert_eq!(status, StatusCode::UNAUTHORIZED);

    let (status, health) = call(app, "GET", "/healthz", None, None).await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(health["db"], true);
}

/// Runs queued jobs until none is due. Unknown kinds are deferred, so this always terminates.
async fn run_all_jobs(state: &api::state::AppState) {
    while jobs::process_next(state).await.unwrap() {}
}
