//! `/puzzles/next` sources (spec 14 §1): `own` (the default) returns only the user's own puzzles, due first,
//! then never-tried ones by common theme and newest game. `library` never returns own puzzles. Other users'
//! puzzles never come back.
mod common;
#[path = "training/seed.rs"]
mod seed;

use axum::http::StatusCode;
use common::{call, env};
use serde_json::Value;
use seed::MATE_FEN;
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

/// An own puzzle on `theme`, attached to `game`.
async fn themed_own_puzzle(pool: &PgPool, user: Uuid, game: Uuid, id: &str, theme: &str) {
    sqlx::query(
        "insert into puzzles (id, source, fen, moves, has_setup, rating, themes, user_id, game_id, ply) \
         values ($1, 'own', $2, array['d1d8'], false, 1200, array[$4], $3, $5, 4)",
    )
    .bind(id)
    .bind(seed::MATE_FEN)
    .bind(user)
    .bind(theme)
    .bind(game)
    .execute(pool)
    .await
    .expect("insert themed own puzzle");
}

#[tokio::test]
async fn default_source_is_own_and_library_never_returns_own() {
    let t = env("http://unused.invalid").await;
    let a = seed::user(&t.pool, 720_010, Some(1000)).await;
    let token = seed::sign_in(&t.pool, a, "default-source-token").await;
    seed::lichess_puzzles(&t.pool, 5, 1000).await;
    let g = seed::game(&t.pool, a, "white", "loss", "checkmated", &["e2e4", "e7e5"], 3).await;
    own_puzzle_in(&t.pool, a, g, "own-d-1").await;
    own_puzzle_in(&t.pool, a, g, "own-d-2").await;

    // No `source` means own: the lichess puzzles stay out even though n is larger than the own pool.
    for uri in ["/v1/puzzles/next?n=10", "/v1/puzzles/next?n=10&source=own", "/v1/puzzles/batch?n=50"] {
        let (status, body) = call(&t.app, "GET", uri, Some(&token), None).await;
        assert_eq!(status, StatusCode::OK, "{uri}: {body}");
        let mut got = ids(&body);
        got.sort();
        assert_eq!(got, ["own-d-1", "own-d-2"], "{uri}: {body}");
    }

    // `library` returns Lichess puzzles only, never the own ones, even when own puzzles are due.
    due_now(&t.pool, a, "own-d-1").await;
    let (status, body) = call(&t.app, "GET", "/v1/puzzles/next?n=10&source=library", Some(&token), None).await;
    assert_eq!(status, StatusCode::OK, "{body}");
    assert_eq!(body["items"].as_array().unwrap().len(), 5, "{body}");
    assert!(ids(&body).iter().all(|id| id.starts_with("lp-")), "{body}");
    let (_, body) = call(&t.app, "GET", "/v1/puzzles/batch?n=50&source=library", Some(&token), None).await;
    assert!(ids(&body).iter().all(|id| id.starts_with("lp-")), "{body}");

    let (status, body) = call(&t.app, "GET", "/v1/puzzles/next?source=mine", Some(&token), None).await;
    assert_eq!(status, StatusCode::BAD_REQUEST, "{body}");
    assert_eq!(body["error"]["code"], "bad_source", "{body}");
    let (status, body) = call(&t.app, "GET", "/v1/puzzles/batch?source=bogus", Some(&token), None).await;
    assert_eq!(status, StatusCode::BAD_REQUEST, "{body}");
    assert_eq!(body["error"]["code"], "bad_source", "{body}");
}

#[tokio::test]
async fn unattempted_own_puzzles_outside_the_newest_100_games_are_not_served() {
    let t = env("http://unused.invalid").await;
    let c = seed::user(&t.pool, 720_020, Some(1000)).await;
    let token = seed::sign_in(&t.pool, c, "window-token").await;
    // One game 500 hours back, then 100 newer games: the old game is outside the newest 100.
    let old = seed::game(&t.pool, c, "white", "loss", "checkmated", &["e2e4", "e7e5"], 500).await;
    let newest = seed::game(&t.pool, c, "white", "loss", "checkmated", &["e2e4", "e7e5"], 1).await;
    for hours in 2..=100 {
        seed::game(&t.pool, c, "white", "loss", "checkmated", &["e2e4", "e7e5"], hours).await;
    }
    own_puzzle_in(&t.pool, c, old, "own-c-old").await;
    own_puzzle_in(&t.pool, c, old, "own-c-old-due").await;
    due_now(&t.pool, c, "own-c-old-due").await;
    own_puzzle_in(&t.pool, c, newest, "own-c-new").await;

    let (status, body) = call(&t.app, "GET", "/v1/puzzles/next?n=10&source=own", Some(&token), None).await;
    assert_eq!(status, StatusCode::OK, "{body}");
    // The due puzzle from the old game is outside the window too: due and new share one window (spec 16 §1.1).
    assert_eq!(ids(&body), ["own-c-new"], "{body}");
}

#[tokio::test]
async fn own_theme_filter_is_strict_and_orders_by_common_theme() {
    let t = env("http://unused.invalid").await;
    let a = seed::user(&t.pool, 720_011, Some(1000)).await;
    let token = seed::sign_in(&t.pool, a, "theme-order-token").await;
    let old = seed::game(&t.pool, a, "white", "loss", "checkmated", &["e2e4", "e7e5"], 50).await;
    let mid = seed::game(&t.pool, a, "white", "loss", "checkmated", &["e2e4", "e7e5"], 10).await;
    let new = seed::game(&t.pool, a, "white", "loss", "checkmated", &["e2e4", "e7e5"], 2).await;
    // Two forks (so fork is the most common theme) and one pin, which is the newest game.
    themed_own_puzzle(&t.pool, a, old, "own-t-fork-old", "fork").await;
    themed_own_puzzle(&t.pool, a, mid, "own-t-fork-mid", "fork").await;
    themed_own_puzzle(&t.pool, a, new, "own-t-pin", "pin").await;

    // Most common theme first, newest game first within the count order.
    let (_, body) = call(&t.app, "GET", "/v1/puzzles/next?n=10", Some(&token), None).await;
    assert_eq!(ids(&body), ["own-t-fork-mid", "own-t-fork-old", "own-t-pin"], "{body}");

    // A theme filter keeps only matching own puzzles.
    let (_, body) = call(&t.app, "GET", "/v1/puzzles/next?n=10&theme=pin", Some(&token), None).await;
    assert_eq!(ids(&body), ["own-t-pin"], "{body}");

    // No own puzzle has the theme: an empty list, never a fallback to all own puzzles or Lichess.
    seed::lichess_puzzles(&t.pool, 3, 1000).await;
    let (status, body) = call(&t.app, "GET", "/v1/puzzles/next?n=10&theme=zugzwang", Some(&token), None).await;
    assert_eq!(status, StatusCode::OK, "{body}");
    assert!(ids(&body).is_empty(), "strict: {body}");
}

#[tokio::test]
async fn themes_list_the_own_themes_most_common_first() {
    let t = env("http://unused.invalid").await;
    let a = seed::user(&t.pool, 720_040, Some(1000)).await;
    let other = seed::user(&t.pool, 720_041, Some(1000)).await;
    let token = seed::sign_in(&t.pool, a, "themes-token").await;
    let g1 = seed::game(&t.pool, a, "white", "loss", "checkmated", &["e2e4", "e7e5"], 2).await;
    let g2 = seed::game(&t.pool, a, "white", "loss", "checkmated", &["e2e4", "e7e5"], 3).await;
    let theirs = seed::game(&t.pool, other, "white", "loss", "checkmated", &["e2e4", "e7e5"], 1).await;
    themed_own_puzzle(&t.pool, a, g1, "own-th-1", "pin").await;
    themed_own_puzzle(&t.pool, a, g2, "own-th-2", "fork").await;
    themed_own_puzzle(&t.pool, a, g2, "own-th-3", "fork").await;
    themed_own_puzzle(&t.pool, other, theirs, "own-th-other", "skewer").await;

    let (status, body) = call(&t.app, "GET", "/v1/puzzles/themes?source=own", Some(&token), None).await;
    assert_eq!(status, StatusCode::OK, "{body}");
    assert_eq!(
        body["items"],
        serde_json::json!([{"theme": "fork", "count": 2}, {"theme": "pin", "count": 1}]),
        "{body}"
    );
    let (status, body) = call(&t.app, "GET", "/v1/puzzles/themes", Some(&token), None).await;
    assert_eq!(status, StatusCode::OK, "the default source is own: {body}");
    assert_eq!(body["items"].as_array().unwrap().len(), 2, "{body}");
    let (status, body) = call(&t.app, "GET", "/v1/puzzles/themes?source=library", Some(&token), None).await;
    assert_eq!(status, StatusCode::BAD_REQUEST, "{body}");
    assert_eq!(body["error"]["code"], "bad_source", "{body}");
}

#[tokio::test]
async fn own_puzzles_carry_their_origin_and_kind_and_library_has_none() {
    let t = env("http://unused.invalid").await;
    let a = seed::user(&t.pool, 720_050, Some(1000)).await;
    let token = seed::sign_in(&t.pool, a, "origin-token").await;
    seed::lichess_puzzles(&t.pool, 2, 1000).await;
    let winning = seed::game(&t.pool, a, "white", "loss", "checkmated", &["e2e4", "e7e5"], 3).await;
    let costly = seed::game(&t.pool, a, "white", "loss", "checkmated", &["e2e4", "e7e5"], 4).await;
    // The user's move at ply 4 (move 3): a mate was there, so it is a win to convert.
    analysed_move(&t.pool, winning, Some(400), Some(3), "Ra1", "Rd8#").await;
    own_puzzle_in(&t.pool, a, winning, "own-o-win").await;
    seed::tag(&t.pool, winning, "missed_mate", 4).await;
    // Only 40 cp was there: the puzzle limits the damage, so it is a save.
    analysed_move(&t.pool, costly, Some(40), None, "Qe2", "Rd8").await;
    own_puzzle_in(&t.pool, a, costly, "own-o-save").await;

    let (status, body) = call(&t.app, "GET", "/v1/puzzles/next?n=10", Some(&token), None).await;
    assert_eq!(status, StatusCode::OK, "{body}");
    let win = body["items"].as_array().unwrap().iter().find(|i| i["id"] == "own-o-win").expect("win puzzle");
    let origin = &win["origin"];
    assert_eq!(origin["game_id"], winning.to_string().as_str(), "{body}");
    assert_eq!(origin["opp_username"], "opp");
    assert_eq!(origin["color"], "white");
    assert_eq!(origin["move_no"], 3);
    assert_eq!(origin["played_san"], "Ra1");
    assert_eq!(origin["best_san"], "Rd8#");
    assert_eq!(origin["cp_before"], 400);
    assert_eq!(origin["cp_after"], -50);
    assert_eq!(origin["mate_before"], 3);
    assert!(origin["mate_after"].is_null());
    assert_eq!(origin["kind"], "win");
    assert_eq!(origin["tags"], serde_json::json!(["missed_mate"]));
    assert!(origin["end_time"].is_string(), "{body}");

    let save = body["items"].as_array().unwrap().iter().find(|i| i["id"] == "own-o-save").expect("save puzzle");
    assert_eq!(save["origin"]["kind"], "save", "{body}");
    assert_eq!(save["origin"]["move_no"], 3);
    assert_eq!(save["origin"]["tags"], serde_json::json!([]));

    let (_, lib) = call(&t.app, "GET", "/v1/puzzles/next?n=10&source=library", Some(&token), None).await;
    assert!(lib["items"].as_array().unwrap().iter().all(|i| i["origin"].is_null()), "{lib}");
}

/// The user's analysed ply 4 in `game`: `cp_before`, `mate_before` and the played and best moves in SAN.
async fn analysed_move(pool: &PgPool, game: Uuid, cp_before: Option<i32>, mate_before: Option<i32>, played: &str, best: &str) {
    sqlx::query(
        "insert into move_analysis (game_id, ply, fen_before, played_uci, played_san, best_uci, best_san, pv_san, \
         win_before, win_after, label, cp_before, cp_after, mate_before, mate_after) \
         values ($1, 4, $2, 'a1a2', $3, 'd1d8', $4, array[$4], 60, 10, 'blunder', $5, -50, $6, null)",
    )
    .bind(game)
    .bind(MATE_FEN)
    .bind(played)
    .bind(best)
    .bind(cp_before)
    .bind(mate_before)
    .execute(pool)
    .await
    .expect("insert move_analysis");
}
