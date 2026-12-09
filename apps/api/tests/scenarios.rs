//! Scenarios over HTTP: the grouped list, run start (with `start_cp`), legality, cross-user 404s, and
//! the finish endpoint. The browser plays the engine; the server replays the line and judges it.
mod common;
#[path = "training/seed.rs"]
mod seed;

use api::scenarios::{run_end, run_load};
use axum::http::StatusCode;
use common::{call, env, TestEnv};
use serde_json::json;
use seed::MATE_FEN;
use uuid::Uuid;

/// A quiet position, white to move, where a bishop move is harmless.
const QUIET_FEN: &str = "r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3";

/// A scenario row for `user` on the game `game`, at `ply`, with a start score of +0.60.
async fn scenario(t: &TestEnv, user: Uuid, game: Uuid, ply: i32, fen: &str, theme: &str, objective: &str) -> Uuid {
    sqlx::query_scalar(
        "insert into scenarios (user_id, game_id, ply, fen, theme, objective, start_cp) \
         values ($1, $2, $3, $4, $5, $6, 60) returning id",
    )
    .bind(user)
    .bind(game)
    .bind(ply)
    .bind(fen)
    .bind(theme)
    .bind(objective)
    .fetch_one(&t.pool)
    .await
    .expect("insert scenario")
}

#[tokio::test]
async fn list_start_and_legality_are_scoped_to_the_owner() {
    let t = env("http://unused.invalid").await;
    let user = seed::user(&t.pool, 720_001, Some(1000)).await;
    let other = seed::user(&t.pool, 720_002, Some(1000)).await;
    let token = seed::sign_in(&t.pool, user, "scenario-token").await;
    let other_token = seed::sign_in(&t.pool, other, "scenario-other").await;
    let game = seed::game(&t.pool, user, "white", "loss", "checkmated", &["e2e4", "e7e5"], 3).await;
    let id = scenario(&t, user, game, 4, MATE_FEN, "missed_win", "win").await;

    let (status, body) = call(&t.app, "GET", "/v1/scenarios", Some(&token), None).await;
    assert_eq!(status, StatusCode::OK, "{body}");
    let group = &body["groups"][0];
    assert_eq!((group["theme"].as_str(), group["title"].as_str()), (Some("missed_win"), Some("Find the win")));
    assert_eq!(group["items"][0]["move_number"], 3);
    assert_eq!(group["items"][0]["best_status"], "none");
    assert_eq!(group["items"][0]["opp_username"], "opp");
    assert_eq!(group["items"][0]["result"], "loss");
    assert!(group["items"][0]["end_time"].is_string(), "{body}");

    let (_, body) = call(&t.app, "GET", "/v1/scenarios", Some(&other_token), None).await;
    assert_eq!(body["groups"], json!([]));
    let (status, _) = call(&t.app, "POST", &format!("/v1/scenarios/{id}/runs"), Some(&other_token), None).await;
    assert_eq!(status, StatusCode::NOT_FOUND);

    let (status, started) = call(&t.app, "POST", &format!("/v1/scenarios/{id}/runs"), Some(&token), None).await;
    assert_eq!(status, StatusCode::OK, "{started}");
    assert_eq!(started["orientation"], "white");
    assert_eq!(started["moves_left"], 12);
    assert_eq!(started["engine_skill"], 6, "no ladder row: the rung above 1000 is 1100, so skill (1100-500)/100");
    assert_eq!(started["start_cp"], 60);
    assert_eq!(started["fen"], MATE_FEN);
    let finish = format!("/v1/scenario-runs/{}/finish", started["run_id"].as_str().unwrap());

    let (status, body) = call(&t.app, "POST", &finish, Some(&token), Some(json!({"moves_uci": ["a1a7"]}))).await;
    assert_eq!(status, StatusCode::BAD_REQUEST);
    assert_eq!(body["error"]["code"], "illegal_move");
    let (status, _) = call(&t.app, "POST", &finish, Some(&other_token), Some(json!({"moves_uci": ["d1d8"]}))).await;
    assert_eq!(status, StatusCode::NOT_FOUND);
}

#[tokio::test]
async fn a_mate_finish_is_judged_by_the_server_and_stored_once() {
    let t = env("http://unused.invalid").await;
    let user = seed::user(&t.pool, 720_003, Some(1000)).await;
    let token = seed::sign_in(&t.pool, user, "mate-token").await;
    let game = seed::game(&t.pool, user, "white", "loss", "checkmated", &["e2e4", "e7e5"], 3).await;
    let id = scenario(&t, user, game, 4, MATE_FEN, "missed_win", "win").await;
    let (_, started) = call(&t.app, "POST", &format!("/v1/scenarios/{id}/runs"), Some(&token), None).await;
    let run_id = started["run_id"].as_str().unwrap().to_string();
    let finish = format!("/v1/scenario-runs/{run_id}/finish");

    // The browser's own score is ignored: the server sees the checkmate.
    let (status, verdict) = call(
        &t.app,
        "POST",
        &finish,
        Some(&token),
        Some(json!({"moves_uci": ["d1d8"], "final_cp": -300, "final_mate": null})),
    )
    .await;
    assert_eq!(status, StatusCode::OK, "{verdict}");
    assert_eq!(verdict["status"], "passed");
    assert_eq!(verdict["final_cp"], 10_000, "a mate for the user is scored as the mate stand-in");
    assert_eq!(verdict["debrief_facts"]["user_moves_san"], json!(["Rd8#"]));
    assert_eq!(verdict["debrief_facts"]["engine_moves_san"], json!([]));
    assert_eq!(verdict["debrief_facts"]["start_cp"], 60);
    assert_eq!(verdict["debrief_facts"]["final_mate"], 1);
    assert_eq!(verdict["debrief_facts"]["result"], "passed");
    assert!(verdict["debrief_facts"].get("user_id").is_none(), "the facts carry no user id");

    let stored: (String, Option<i32>, Vec<String>) =
        sqlx::query_as("select status, final_cp, moves_uci from scenario_runs where id = $1")
            .bind(Uuid::parse_str(&run_id).unwrap())
            .fetch_one(&t.pool)
            .await
            .unwrap();
    assert_eq!(stored, ("passed".to_string(), Some(10_000), vec!["d1d8".to_string()]));

    let (status, body) = call(&t.app, "POST", &finish, Some(&token), Some(json!({"moves_uci": ["d1d8"]}))).await;
    assert_eq!(status, StatusCode::CONFLICT, "{body}");
    assert_eq!(body["error"]["code"], "not_active");

    let (_, groups) = call(&t.app, "GET", "/v1/scenarios", Some(&token), None).await;
    assert_eq!(groups["groups"][0]["items"][0]["best_status"], "passed");
}

#[tokio::test]
async fn a_finished_line_with_engine_replies_is_scored_from_the_final_eval() {
    let t = env("http://unused.invalid").await;
    let user = seed::user(&t.pool, 720_004, Some(1000)).await;
    let token = seed::sign_in(&t.pool, user, "long-token").await;
    let game = seed::game(&t.pool, user, "white", "loss", "resigned", &["e2e4", "e7e5"], 3).await;
    let id = scenario(&t, user, game, 4, QUIET_FEN, "dont_resign", "hold").await;
    let (_, started) = call(&t.app, "POST", &format!("/v1/scenarios/{id}/runs"), Some(&token), None).await;
    let finish = format!("/v1/scenario-runs/{}/finish", started["run_id"].as_str().unwrap());

    // The user plays Bc4 and the browser's engine answers Bc5: two plies, final eval +0.30 for the user.
    let line = json!({"moves_uci": ["f1c4", "f8c5"], "final_cp": 30, "final_mate": null});
    let (status, verdict) = call(&t.app, "POST", &finish, Some(&token), Some(line)).await;
    assert_eq!(status, StatusCode::OK, "{verdict}");
    assert_eq!(verdict["status"], "passed", "hold passes at -1.50 or better");
    assert_eq!(verdict["final_cp"], 30);
    assert_eq!(verdict["debrief_facts"]["user_moves_san"], json!(["Bc4"]));
    assert_eq!(verdict["debrief_facts"]["engine_moves_san"], json!(["Bc5"]));
    assert_eq!(verdict["debrief_facts"]["final_cp"], 30);
}

#[tokio::test]
async fn a_line_over_twelve_user_moves_or_with_an_illegal_move_is_refused() {
    let t = env("http://unused.invalid").await;
    let user = seed::user(&t.pool, 720_005, Some(1000)).await;
    let token = seed::sign_in(&t.pool, user, "limit-token").await;
    let game = seed::game(&t.pool, user, "white", "loss", "resigned", &["e2e4", "e7e5"], 3).await;
    let id = scenario(&t, user, game, 4, QUIET_FEN, "dont_resign", "hold").await;
    let (_, started) = call(&t.app, "POST", &format!("/v1/scenarios/{id}/runs"), Some(&token), None).await;
    let finish = format!("/v1/scenario-runs/{}/finish", started["run_id"].as_str().unwrap());

    let long: Vec<&str> = std::iter::repeat_n("f1c4", 25).collect();
    let (status, body) = call(&t.app, "POST", &finish, Some(&token), Some(json!({"moves_uci": long}))).await;
    assert_eq!(status, StatusCode::BAD_REQUEST, "{body}");
    assert_eq!(body["error"]["code"], "illegal_move");

    let (status, body) = call(&t.app, "POST", &finish, Some(&token), Some(json!({"moves_uci": ["f1c4", "a1a8"]}))).await;
    assert_eq!(status, StatusCode::BAD_REQUEST, "{body}");
    assert_eq!(body["error"]["code"], "illegal_move");
}

#[tokio::test]
async fn only_one_of_two_concurrent_finishes_stores_the_run() {
    let t = env("http://unused.invalid").await;
    let user = seed::user(&t.pool, 720_001, Some(1000)).await;
    let game = seed::game(&t.pool, user, "white", "loss", "checkmated", &["e2e4", "e7e5"], 2).await;
    let scenario_id = scenario(&t, user, game, 2, MATE_FEN, "missed_win", "win").await;
    let run_id: Uuid = sqlx::query_scalar(
        "insert into scenario_runs (scenario_id, user_id, fen, engine_skill) values ($1, $2, $3, 5) returning id",
    )
    .bind(scenario_id)
    .bind(user)
    .bind(MATE_FEN)
    .fetch_one(&t.pool)
    .await
    .unwrap();

    // Both finishers load the run while it is still active, then race to store it.
    let run = run_load::load(&t.pool, user, run_id).await.unwrap();
    let moves = vec!["d1d8".to_string()];
    let (a, b) = tokio::join!(
        run_end::finish(&t.pool, &run, &moves, None, None),
        run_end::finish(&t.pool, &run, &moves, None, None),
    );
    let wins = [a.is_ok(), b.is_ok()].iter().filter(|won| **won).count();
    assert_eq!(wins, 1, "exactly one finish may store the run");
}

#[tokio::test]
async fn starting_again_reuses_the_active_run() {
    let t = env("http://unused.invalid").await;
    let user = seed::user(&t.pool, 720_010, Some(1000)).await;
    let token = seed::sign_in(&t.pool, user, "scenario-reuse").await;
    let game = seed::game(&t.pool, user, "white", "loss", "checkmated", &["e2e4", "e7e5"], 3).await;
    let id = scenario(&t, user, game, 4, QUIET_FEN, "missed_win", "win").await;
    let path = format!("/v1/scenarios/{id}/runs");

    let (status, first) = call(&t.app, "POST", &path, Some(&token), None).await;
    assert_eq!(status, StatusCode::OK, "{first}");
    let (status, second) = call(&t.app, "POST", &path, Some(&token), None).await;
    assert_eq!(status, StatusCode::OK, "{second}");
    assert_eq!(first["run_id"], second["run_id"], "the active run is returned, not a new one");
    let runs: i64 = sqlx::query_scalar("select count(*) from scenario_runs where scenario_id = $1")
        .bind(id)
        .fetch_one(&t.pool)
        .await
        .unwrap();
    assert_eq!(runs, 1);
}
