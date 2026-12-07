//! Scenarios over HTTP: the grouped list, run start, legality, cross-user 404s, and runs played to the end
//! against Stockfish. Engine tests skip with a message when no `stockfish` is on PATH.
mod common;
#[path = "training/seed.rs"]
mod seed;

use api::analysis::san::from_fen;
use axum::http::StatusCode;
use common::{call, env, TestEnv};
use serde_json::{json, Value};
use seed::MATE_FEN;
use shakmaty::{CastlingMode, Position};
use uuid::Uuid;

const QUIET_FEN: &str = "r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3";

/// A scenario row for `user` on the game `game`, at `ply`.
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

    let (_, body) = call(&t.app, "GET", "/v1/scenarios", Some(&other_token), None).await;
    assert_eq!(body["groups"], json!([]));
    let (status, _) = call(&t.app, "POST", &format!("/v1/scenarios/{id}/runs"), Some(&other_token), None).await;
    assert_eq!(status, StatusCode::NOT_FOUND);

    let (status, started) = call(&t.app, "POST", &format!("/v1/scenarios/{id}/runs"), Some(&token), None).await;
    assert_eq!(status, StatusCode::OK, "{started}");
    assert_eq!(started["orientation"], "white");
    assert_eq!(started["moves_left"], 12);
    assert_eq!(started["engine_skill"], 6, "no ladder row: the rung above 1000 is 1100, so skill (1100-500)/100");
    assert_eq!(started["fen"], MATE_FEN);
    let run = format!("/v1/scenario-runs/{}/move", started["run_id"].as_str().unwrap());

    let (status, body) = call(&t.app, "POST", &run, Some(&token), Some(json!({"uci": "a1a7"}))).await;
    assert_eq!(status, StatusCode::BAD_REQUEST);
    assert_eq!(body["error"]["code"], "illegal_move");
    let (status, _) = call(&t.app, "POST", &run, Some(&other_token), Some(json!({"uci": "d1d8"}))).await;
    assert_eq!(status, StatusCode::NOT_FOUND);
}

#[tokio::test]
async fn a_mate_in_one_ends_the_run_as_passed() {
    if !seed::engine_available().await {
        eprintln!("skipping scenario engine test: no stockfish on PATH");
        return;
    }
    let t = env("http://unused.invalid").await;
    let user = seed::user(&t.pool, 720_003, Some(1000)).await;
    let token = seed::sign_in(&t.pool, user, "mate-token").await;
    let game = seed::game(&t.pool, user, "white", "loss", "checkmated", &["e2e4", "e7e5"], 3).await;
    let id = scenario(&t, user, game, 4, MATE_FEN, "missed_win", "win").await;
    let (_, started) = call(&t.app, "POST", &format!("/v1/scenarios/{id}/runs"), Some(&token), None).await;
    let run = format!("/v1/scenario-runs/{}/move", started["run_id"].as_str().unwrap());

    let (status, turn) = call(&t.app, "POST", &run, Some(&token), Some(json!({"uci": "d1d8"}))).await;
    assert_eq!(status, StatusCode::OK, "{turn}");
    assert_eq!(turn["status"], "passed");
    assert_eq!(turn["final_cp"], 10_000, "a mate for the user is scored as the mate stand-in");
    assert!(turn.get("engine_uci").is_none(), "no engine reply after mate");
    // No LLM in tests, so the debrief is the template; the finishing move returns it and the row keeps it.
    assert!(turn["debrief"]["verdict"].as_str().unwrap().starts_with("The run ended passed"), "{turn}");
    assert!(turn["debrief"]["key_moment"].is_string() && turn["debrief"]["tip"].is_string(), "{turn}");
    let run_id = Uuid::parse_str(started["run_id"].as_str().unwrap()).unwrap();
    let stored: Option<Value> = sqlx::query_scalar("select debrief from scenario_runs where id = $1")
        .bind(run_id)
        .fetch_one(&t.pool)
        .await
        .unwrap();
    assert_eq!(stored, Some(turn["debrief"].clone()));
    let (status, body) = call(&t.app, "POST", &run, Some(&token), Some(json!({"uci": "d1d8"}))).await;
    assert_eq!(status, StatusCode::CONFLICT, "{body}");

    let (_, groups) = call(&t.app, "GET", "/v1/scenarios", Some(&token), None).await;
    assert_eq!(groups["groups"][0]["items"][0]["best_status"], "passed");
}

#[tokio::test]
async fn the_finishing_move_stores_the_verdict_in_the_same_request() {
    if !seed::engine_available().await {
        eprintln!("skipping scenario engine test: no stockfish on PATH");
        return;
    }
    let t = env("http://unused.invalid").await;
    let user = seed::user(&t.pool, 720_005, Some(1000)).await;
    let token = seed::sign_in(&t.pool, user, "store-token").await;
    let game = seed::game(&t.pool, user, "white", "loss", "checkmated", &["e2e4", "e7e5"], 3).await;
    let id = scenario(&t, user, game, 4, MATE_FEN, "missed_win", "win").await;
    let (_, started) = call(&t.app, "POST", &format!("/v1/scenarios/{id}/runs"), Some(&token), None).await;
    let run_id = Uuid::parse_str(started["run_id"].as_str().unwrap()).unwrap();
    let run = format!("/v1/scenario-runs/{run_id}/move");

    let (status, turn) = call(&t.app, "POST", &run, Some(&token), Some(json!({"uci": "d1d8"}))).await;
    assert_eq!(status, StatusCode::OK, "{turn}");
    // Read straight after the response: the verdict is already stored, not left for a later job.
    let stored: (String, Option<i32>, Option<Value>) =
        sqlx::query_as("select status, final_cp, debrief from scenario_runs where id = $1")
            .bind(run_id)
            .fetch_one(&t.pool)
            .await
            .unwrap();
    assert_eq!(stored.0, turn["status"]);
    assert_eq!(stored.1.map(i64::from), turn["final_cp"].as_i64());
    assert_eq!(stored.2.as_ref(), Some(&turn["debrief"]));
}

#[tokio::test]
async fn a_run_plays_to_the_end_against_the_engine() {
    if !seed::engine_available().await {
        eprintln!("skipping scenario engine test: no stockfish on PATH");
        return;
    }
    let t = env("http://unused.invalid").await;
    let user = seed::user(&t.pool, 720_004, Some(1000)).await;
    let token = seed::sign_in(&t.pool, user, "long-token").await;
    let game = seed::game(&t.pool, user, "white", "loss", "resigned", &["e2e4", "e7e5"], 3).await;
    let id = scenario(&t, user, game, 4, QUIET_FEN, "dont_resign", "hold").await;
    let (status, started) = call(&t.app, "POST", &format!("/v1/scenarios/{id}/runs"), Some(&token), None).await;
    assert_eq!(status, StatusCode::OK, "{started}");
    let run = format!("/v1/scenario-runs/{}/move", started["run_id"].as_str().unwrap());

    // Play the first legal move each time until the run ends (at most 12 user moves).
    let mut fen = QUIET_FEN.to_string();
    let mut last: Value = Value::Null;
    for turn_no in 0..12 {
        // The per-user limiter allows a burst of 10, then one move every 2 s.
        if turn_no >= 10 {
            tokio::time::sleep(std::time::Duration::from_millis(2100)).await;
        }
        let pos = from_fen(&fen).unwrap();
        let mv = pos.legal_moves().first().cloned().expect("a legal move");
        let uci = mv.to_uci(CastlingMode::Standard).to_string();
        let (status, turn) = call(&t.app, "POST", &run, Some(&token), Some(json!({"uci": uci}))).await;
        assert_eq!(status, StatusCode::OK, "{turn}");
        fen = turn["fen"].as_str().unwrap().to_string();
        last = turn;
        if last["status"] != "active" {
            break;
        }
        assert!(last.get("debrief").is_none(), "only the finishing move carries a debrief");
        assert!(last["engine_uci"].is_string(), "the engine replies while the run is active");
    }
    assert_ne!(last["status"], "active", "the run ends within 12 user moves");
    assert!(last["final_cp"].is_i64());
    let verdict = last["debrief"]["verdict"].as_str().expect("the finishing move carries a debrief");
    assert!(verdict.contains(last["status"].as_str().unwrap()), "{verdict}");
    assert!((0..12).contains(&last["moves_left"].as_i64().unwrap()));
    let stored: (String, Option<i32>) = sqlx::query_as(
        "select status, final_cp from scenario_runs where id = $1",
    )
    .bind(Uuid::parse_str(started["run_id"].as_str().unwrap()).unwrap())
    .fetch_one(&t.pool)
    .await
    .unwrap();
    assert_eq!(stored.0, last["status"].as_str().unwrap());
    assert_eq!(stored.1.map(i64::from), last["final_cp"].as_i64());
}

#[tokio::test]
async fn only_one_of_two_concurrent_moves_claims_the_turn() {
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

    let moves = vec!["d1d8".to_string()];
    let (a, b) = tokio::join!(
        api::scenarios::run::claim(&t.pool, run_id, 0, &moves),
        api::scenarios::run::claim(&t.pool, run_id, 0, &moves),
    );
    let wins = [a.unwrap(), b.unwrap()].iter().filter(|won| **won).count();
    assert_eq!(wins, 1, "exactly one turn may claim the run");
    // Once the run has ended, no turn can claim it again.
    sqlx::query("update scenario_runs set status = 'passed' where id = $1").bind(run_id).execute(&t.pool).await.unwrap();
    assert!(!api::scenarios::run::claim(&t.pool, run_id, 1, &moves).await.unwrap());
}
