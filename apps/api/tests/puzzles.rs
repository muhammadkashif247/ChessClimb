//! Puzzles over HTTP and the training build: own puzzles and scenarios from analysed games, selection
//! order, attempts that move the Elo rating, due SRS items first, and user isolation. No engine needed.
mod common;
#[path = "training/seed.rs"]
mod seed;

use api::puzzles::training;
use axum::http::StatusCode;
use common::{call, env};
use serde_json::{json, Value};
use seed::MATE_FEN;

#[tokio::test]
async fn build_training_makes_own_puzzles_and_scenarios_once() {
    let t = env("http://unused.invalid").await;
    let user = seed::user(&t.pool, 710_001, Some(1100)).await;
    let blunder = seed::game(&t.pool, user, "white", "loss", "checkmated", &["e2e4", "e7e5", "g1f3", "b8c6", "f1c4"], 2).await;
    let mate = seed::Ply { ply: 4, fen: MATE_FEN, best: "d1d8", pv: &["Rd8#"], label: "blunder", before: 60.0, after: 5.0 };
    seed::analysis(&t.pool, blunder, mate).await;
    seed::tag(&t.pool, blunder, "missed_mate", 4).await;
    let resigned = seed::game(&t.pool, user, "white", "loss", "resigned", &["e2e4", "e7e5"], 5).await;
    seed::tag(&t.pool, resigned, "early_resign", -1).await;

    training::run(&t.state, user).await.expect("build_training");
    training::run(&t.state, user).await.expect("a second build changes nothing");

    let own: Vec<(String, i32)> =
        sqlx::query_as("select id, rating from puzzles where user_id = $1 order by id")
            .bind(user)
            .fetch_all(&t.pool)
            .await
            .unwrap();
    assert_eq!(own, vec![(format!("own-{blunder}-4"), 1400)]);

    let scenarios: Vec<(String, String)> =
        sqlx::query_as("select theme, objective from scenarios where user_id = $1 order by theme")
            .bind(user)
            .fetch_all(&t.pool)
            .await
            .unwrap();
    assert_eq!(
        scenarios,
        vec![
            ("dont_resign".to_string(), "hold".to_string()),
            ("missed_win".to_string(), "win".to_string()),
        ]
    );
}

#[tokio::test]
async fn selection_attempts_and_due_items() {
    let t = env("http://unused.invalid").await;
    let user = seed::user(&t.pool, 710_002, Some(1000)).await;
    let other = seed::user(&t.pool, 710_003, Some(1000)).await;
    let token = seed::sign_in(&t.pool, user, "puzzle-token").await;
    let other_token = seed::sign_in(&t.pool, other, "other-puzzle-token").await;
    seed::lichess_puzzles(&t.pool, 12, 1000).await;
    seed::own_puzzle(&t.pool, user, "own-test-1", 1200).await;

    let (status, body) = call(&t.app, "GET", "/v1/puzzles/next?n=10", Some(&token), None).await;
    assert_eq!(status, StatusCode::OK, "{body}");
    assert_eq!(body["items"].as_array().unwrap().len(), 10);
    assert_eq!(body["puzzle_rating"].as_f64(), Some(1000.0));
    // Own puzzles come before Lichess ones, so pick a rating-1000 Lichess puzzle for the Elo checks.
    let first = ids(&body).into_iter().find(|id| id.starts_with("lp-")).unwrap();

    // A miss at equal rating costs 16 points and enters the SRS queue, due tomorrow.
    let (status, body) = call(
        &t.app,
        "POST",
        &format!("/v1/puzzles/{first}/attempt"),
        Some(&token),
        Some(json!({"solved": false, "ms": 4000})),
    )
    .await;
    assert_eq!(status, StatusCode::OK, "{body}");
    assert_eq!(body["puzzle_rating"].as_f64(), Some(984.0));
    assert_eq!(body["delta"].as_f64(), Some(-16.0));
    let (_, body) = call(&t.app, "GET", "/v1/puzzles/next?n=10", Some(&token), None).await;
    assert!(!ids(&body).contains(&first), "a fresh miss is not due yet");

    // Two days later the miss is due and comes first.
    let (status, _) = call(&t.app, "POST", "/v1/__test/time-travel", Some(&token), Some(json!({"days": 2}))).await;
    assert_eq!(status, StatusCode::NO_CONTENT);
    let (_, body) = call(&t.app, "GET", "/v1/puzzles/next?n=10", Some(&token), None).await;
    assert_eq!(body["items"][0]["id"].as_str(), Some(first.as_str()));

    // Solving it now raises the rating.
    let (_, body) = call(
        &t.app,
        "POST",
        &format!("/v1/puzzles/{first}/attempt"),
        Some(&token),
        Some(json!({"solved": true, "ms": 2000})),
    )
    .await;
    assert!(body["delta"].as_f64().unwrap() > 0.0, "{body}");

    // Own puzzles belong to their owner: the other user gets 404 and never sees them.
    let (_, body) = call(&t.app, "GET", "/v1/puzzles/batch?n=50", Some(&token), None).await;
    assert!(ids(&body).contains(&"own-test-1".to_string()));
    let (status, _) = call(
        &t.app,
        "POST",
        "/v1/puzzles/own-test-1/attempt",
        Some(&other_token),
        Some(json!({"solved": true, "ms": 1000})),
    )
    .await;
    assert_eq!(status, StatusCode::NOT_FOUND);
    let (_, body) = call(&t.app, "GET", "/v1/puzzles/batch?n=50", Some(&other_token), None).await;
    assert!(!ids(&body).contains(&"own-test-1".to_string()));

    // Offline attempts: the owner's own puzzle and a Lichess puzzle both count.
    let at = chrono::Utc::now().to_rfc3339();
    let (status, body) = call(
        &t.app,
        "POST",
        "/v1/puzzles/attempts/bulk",
        Some(&token),
        Some(json!({"items": [
            {"puzzle_id": "lp-11", "solved": true, "ms": 3000, "at": at},
            {"puzzle_id": "own-test-1", "solved": true, "ms": 3000, "at": at}
        ]})),
    )
    .await;
    assert_eq!(status, StatusCode::OK, "{body}");
    let attempts: i64 = sqlx::query_scalar("select count(*) from puzzle_attempts where user_id = $1")
        .bind(user)
        .fetch_one(&t.pool)
        .await
        .unwrap();
    assert_eq!(attempts, 4, "miss, solve, and two bulk solves");
}

#[tokio::test]
async fn drill_offers_the_threat_question_and_judges_both_steps() {
    if !seed::engine_available().await {
        eprintln!("skipping drill engine test: no stockfish on PATH");
        return;
    }
    let t = env("http://unused.invalid").await;
    let user = seed::user(&t.pool, 710_004, Some(1000)).await;
    let token = seed::sign_in(&t.pool, user, "drill-token").await;
    // The white knight on c3 hangs to the pawn on d4. The user's move at ply 4 was the blunder.
    const DRILL_FEN: &str = "4k3/8/8/8/3p4/2N5/8/4K3 w - - 0 1";
    let game = seed::game(&t.pool, user, "white", "loss", "checkmated", &["e2e4", "d7d5", "e4d5", "d8d5", "b1c3"], 2).await;
    let hung = seed::Ply { ply: 4, fen: DRILL_FEN, best: "c3e4", pv: &["Ne4"], label: "blunder", before: 50.0, after: 20.0 };
    seed::analysis(&t.pool, game, hung).await;
    seed::tag(&t.pool, game, "hung_piece", 4).await;

    let (status, view) = call(&t.app, "GET", "/v1/drill/next", Some(&token), None).await;
    assert_eq!(status, StatusCode::OK, "{view}");
    let drill_id = format!("{game}:4");
    assert_eq!(view["id"], drill_id.as_str());
    assert_eq!(view["orientation"], "white");
    assert_eq!(view["last_move_uci"], "d8d5");
    assert!(view["options"].as_array().unwrap().iter().any(|o| o["id"] == "c3"));

    let answer = format!("/v1/drill/{drill_id}/answer");
    let (status, body) = call(
        &t.app,
        "POST",
        &answer,
        Some(&token),
        Some(json!({"option_id": "c3", "move_uci": "a1a8"})),
    )
    .await;
    assert_eq!(status, StatusCode::BAD_REQUEST, "{body}");
    assert_eq!(body["error"]["code"], "illegal_move");

    let (status, body) = call(
        &t.app,
        "POST",
        &answer,
        Some(&token),
        Some(json!({"option_id": "c3", "move_uci": "c3e4"})),
    )
    .await;
    assert_eq!(status, StatusCode::OK, "{body}");
    assert_eq!(body["threat_correct"], true);
    assert_eq!(body["correct_option_id"], "c3");
    assert!(!body["best_san"].as_str().unwrap().is_empty());
    let queued: i64 = sqlx::query_scalar("select count(*) from srs_items where user_id = $1 and kind = 'drill'")
        .bind(user)
        .fetch_one(&t.pool)
        .await
        .unwrap();
    assert_eq!(queued, 1, "either outcome puts the position in the drill queue");
    let (status, body) = call(&t.app, "GET", "/v1/drill/next", Some(&token), None).await;
    assert_eq!(status, StatusCode::NOT_FOUND, "a queued, not yet due position is not offered: {body}");
}

fn ids(body: &Value) -> Vec<String> {
    body["items"]
        .as_array()
        .map(|items| items.iter().filter_map(|i| i["id"].as_str().map(str::to_string)).collect())
        .unwrap_or_default()
}
