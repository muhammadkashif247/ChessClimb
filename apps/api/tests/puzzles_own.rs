//! `/puzzles/next?source=own` (spec 05): only the user's own puzzles. Due ones first, then never-tried ones
//! newest game first. Other users' puzzles and Lichess puzzles never come back.
mod common;
#[path = "training/seed.rs"]
mod seed;

use axum::http::StatusCode;
use common::{call, env};
use serde_json::Value;
use sqlx::PgPool;
use uuid::Uuid;

/// An own puzzle attached to `game`, as `own::create_for_games` writes it.
async fn own_puzzle_in(pool: &PgPool, user: Uuid, game: Uuid, id: &str) {
    sqlx::query(
        "insert into puzzles (id, source, fen, moves, has_setup, rating, themes, user_id, game_id, ply) \
         values ($1, 'own', $2, array['d1d8'], false, 1200, array['mate'], $3, $4, 4)",
    )
    .bind(id)
    .bind(seed::MATE_FEN)
    .bind(user)
    .bind(game)
    .execute(pool)
    .await
    .expect("insert own puzzle");
}

/// Makes the puzzle due now in the user's SRS queue.
async fn due_now(pool: &PgPool, user: Uuid, puzzle: &str) {
    sqlx::query(
        "insert into srs_items (user_id, kind, item_id, due_at) values ($1, 'puzzle', $2, now() - interval '1 hour')",
    )
    .bind(user)
    .bind(puzzle)
    .execute(pool)
    .await
    .expect("insert srs item");
}

async fn attempted(pool: &PgPool, user: Uuid, puzzle: &str) {
    sqlx::query(
        "insert into puzzle_attempts (user_id, puzzle_id, solved, ms, rating_before, rating_after) \
         values ($1, $2, false, 4000, 1200, 1184)",
    )
    .bind(user)
    .bind(puzzle)
    .execute(pool)
    .await
    .expect("insert attempt");
}

fn ids(body: &Value) -> Vec<String> {
    body["items"]
        .as_array()
        .expect("items array")
        .iter()
        .map(|i| i["id"].as_str().expect("id").to_string())
        .collect()
}

#[tokio::test]
async fn own_source_returns_only_own_puzzles_due_first_then_newest_game() {
    let t = env("http://unused.invalid").await;
    let a = seed::user(&t.pool, 720_001, Some(1000)).await;
    let b = seed::user(&t.pool, 720_002, Some(1000)).await;
    let token = seed::sign_in(&t.pool, a, "own-source-a-token").await;
    seed::lichess_puzzles(&t.pool, 5, 1000).await;

    let a_old = seed::game(&t.pool, a, "white", "loss", "checkmated", &["e2e4", "e7e5"], 50).await;
    let a_mid = seed::game(&t.pool, a, "white", "loss", "checkmated", &["e2e4", "e7e5"], 10).await;
    let a_new = seed::game(&t.pool, a, "white", "loss", "checkmated", &["e2e4", "e7e5"], 2).await;
    let b_new = seed::game(&t.pool, b, "white", "loss", "checkmated", &["e2e4", "e7e5"], 1).await;

    // A: one due (on the oldest game, so only the SRS rule can put it first), two never tried, one tried.
    own_puzzle_in(&t.pool, a, a_old, "own-a-due").await;
    due_now(&t.pool, a, "own-a-due").await;
    own_puzzle_in(&t.pool, a, a_mid, "own-a-mid").await;
    own_puzzle_in(&t.pool, a, a_new, "own-a-new").await;
    own_puzzle_in(&t.pool, a, a_new, "own-a-tried").await;
    attempted(&t.pool, a, "own-a-tried").await;

    // B: a due and a never-tried own puzzle that A must never see.
    own_puzzle_in(&t.pool, b, b_new, "own-b-due").await;
    due_now(&t.pool, b, "own-b-due").await;
    own_puzzle_in(&t.pool, b, b_new, "own-b-new").await;

    let (status, body) = call(&t.app, "GET", "/v1/puzzles/next?n=10&source=own", Some(&token), None).await;
    assert_eq!(status, StatusCode::OK, "{body}");
    assert_eq!(ids(&body), ["own-a-due", "own-a-new", "own-a-mid"], "{body}");
    assert!(body["items"].as_array().unwrap().iter().all(|i| i["source"] == "own"), "{body}");
    assert!(body["items"][1]["game_url"].is_string(), "own puzzles carry their game url: {body}");
}
