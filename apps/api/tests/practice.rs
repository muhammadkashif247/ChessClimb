//! Practice and deeper insights over HTTP (spec 13 §3 and §7): the timed rush climbs in rating and records
//! nothing, the deep insights bucket phases and hours correctly, and user A never sees user B's data.
mod common;
#[path = "training/seed.rs"]
mod seed;

use axum::http::StatusCode;
use common::{call, env};
use seed::MATE_FEN;
use serde_json::Value;

const START: &str = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";
const ENDGAME: &str = "8/8/4k3/8/8/4K3/4R3/8 w - - 0 1";

/// Lichess puzzles at ratings 600, 620, … 2380: every 45-point band holds at least two.
async fn spread_lichess_puzzles(pool: &sqlx::PgPool) {
    sqlx::query(
        "insert into puzzles (id, source, fen, moves, has_setup, rating, themes, popularity) \
         select 'lp-' || i, 'lichess', $1, array['d1d8'], true, 600 + 20 * i, array['hangingPiece'], 100 \
         from generate_series(0, 89) as i",
    )
    .bind(MATE_FEN)
    .execute(pool)
    .await
    .expect("insert spread puzzles");
}

#[tokio::test]
async fn rush_climbs_in_rating_uses_only_lichess_and_records_nothing() {
    let t = env("http://unused.invalid").await;
    let user = seed::user(&t.pool, 720_001, Some(1000)).await;
    let token = seed::sign_in(&t.pool, user, "rush-token").await;
    spread_lichess_puzzles(&t.pool).await;
    seed::own_puzzle(&t.pool, user, "own-rush-1", 1000).await;

    let (status, body) = call(&t.app, "GET", "/v1/puzzles/rush", Some(&token), None).await;
    assert_eq!(status, StatusCode::OK, "{body}");
    let items = body["items"].as_array().expect("items array");
    assert_eq!(items.len(), 40, "{body}");

    let mut last = 0;
    for (i, item) in items.iter().enumerate() {
        let rating = item["rating"].as_i64().unwrap();
        let (lo, hi) = (600 + 45 * i as i64, 645 + 45 * i as i64);
        assert!(rating >= lo && rating < hi, "item {i} rating {rating} outside [{lo}, {hi})");
        assert!(rating > last, "ratings must climb");
        last = rating;
        assert_eq!(item["source"], "lichess");
        assert!(item["id"].as_str().unwrap().starts_with("lp-"));
    }

    let attempts: i64 = sqlx::query_scalar("select count(*) from puzzle_attempts where user_id = $1")
        .bind(user)
        .fetch_one(&t.pool)
        .await
        .unwrap();
    assert_eq!(attempts, 0, "the rush records nothing");
}

#[tokio::test]
async fn rush_needs_auth() {
    let t = env("http://unused.invalid").await;
    let (status, _) = call(&t.app, "GET", "/v1/puzzles/rush", None, None).await;
    assert_eq!(status, StatusCode::UNAUTHORIZED);
    let (status, _) = call(&t.app, "GET", "/v1/insights/deep", None, None).await;
    assert_eq!(status, StatusCode::UNAUTHORIZED);
}

/// Sets a game's end time and rules after it is seeded.
async fn set_end(pool: &sqlx::PgPool, game: uuid::Uuid, end: &str, rules: &str) {
    sqlx::query("update games set end_time = $2::timestamptz, rules = $3 where id = $1")
        .bind(game)
        .bind(end)
        .bind(rules)
        .execute(pool)
        .await
        .unwrap();
}

fn ply<'a>(ply: i32, fen: &'a str, label: &'a str, before: f64, after: f64) -> seed::Ply<'a> {
    seed::Ply { ply, fen, best: "e2e4", pv: &["e4"], label, before, after }
}

#[tokio::test]
async fn deep_insights_bucket_phases_and_hours_per_user() {
    let t = env("http://unused.invalid").await;
    let user = seed::user(&t.pool, 720_002, Some(1000)).await;
    let other = seed::user(&t.pool, 720_003, Some(1000)).await;
    let empty = seed::user(&t.pool, 720_004, Some(1000)).await;
    let token = seed::sign_in(&t.pool, user, "deep-token").await;
    let other_token = seed::sign_in(&t.pool, other, "deep-other-token").await;
    let empty_token = seed::sign_in(&t.pool, empty, "deep-empty-token").await;

    // User A: game 1 (win, 15:30 UTC) has an opening best, mistake; a middlegame blunder; an endgame best.
    let g1 = seed::game(&t.pool, user, "white", "win", "resigned", &["e2e4"], 1).await;
    set_end(&t.pool, g1, "2026-03-04T15:30:00Z", "chess").await;
    seed::analysis(&t.pool, g1, ply(0, START, "best", 50.0, 50.0)).await;
    seed::analysis(&t.pool, g1, ply(1, START, "mistake", 50.0, 30.0)).await;
    seed::analysis(&t.pool, g1, ply(30, START, "blunder", 60.0, 10.0)).await;
    seed::analysis(&t.pool, g1, ply(50, ENDGAME, "best", 80.0, 80.0)).await;
    // Game 2 (loss, 03:10 UTC): an opening best and a middlegame mistake.
    let g2 = seed::game(&t.pool, user, "white", "loss", "checkmated", &["e2e4"], 2).await;
    set_end(&t.pool, g2, "2026-03-04T03:10:00Z", "chess").await;
    seed::analysis(&t.pool, g2, ply(0, START, "best", 50.0, 50.0)).await;
    seed::analysis(&t.pool, g2, ply(40, START, "mistake", 50.0, 40.0)).await;
    // Game 3 (draw, 15:00 UTC) is not standard chess, so it is left out of the hours.
    let g3 = seed::game(&t.pool, user, "white", "draw", "agreed", &["e2e4"], 3).await;
    set_end(&t.pool, g3, "2026-03-04T15:00:00Z", "bughouse").await;

    // User B: a game at 15:30 UTC with an opening blunder. A must never see it.
    let b1 = seed::game(&t.pool, other, "black", "loss", "checkmated", &["e2e4"], 1).await;
    set_end(&t.pool, b1, "2026-03-04T15:30:00Z", "chess").await;
    seed::analysis(&t.pool, b1, ply(2, START, "blunder", 70.0, 5.0)).await;

    let (status, body) = call(&t.app, "GET", "/v1/insights/deep", Some(&token), None).await;
    assert_eq!(status, StatusCode::OK, "{body}");
    assert_eq!(body["phases"]["opening"]["moves"], 3, "{body}");
    assert_eq!(body["phases"]["opening"]["accuracy"], 80.0);
    assert_eq!(body["phases"]["opening"]["mistakes"], 0.5);
    assert_eq!(body["phases"]["opening"]["blunders"], 0.0);
    assert_eq!(body["phases"]["middlegame"]["moves"], 2);
    assert_eq!(body["phases"]["middlegame"]["accuracy"], 36.1);
    assert_eq!(body["phases"]["middlegame"]["mistakes"], 0.5);
    assert_eq!(body["phases"]["middlegame"]["blunders"], 0.5);
    assert_eq!(body["phases"]["endgame"]["moves"], 1);
    assert_eq!(body["phases"]["endgame"]["accuracy"], 100.0);
    assert_eq!(body["phases"]["endgame"]["mistakes"], 0.0);

    let hours = body["hours"].as_array().expect("hours array");
    assert_eq!(hours.len(), 24);
    for (h, row) in hours.iter().enumerate() {
        assert_eq!(row["hour"], h as i64);
    }
    assert_eq!(hours[3], serde_json::json!({"hour": 3, "games": 1, "win": 0, "loss": 1, "draw": 0}));
    assert_eq!(hours[15], serde_json::json!({"hour": 15, "games": 1, "win": 1, "loss": 0, "draw": 0}));
    let total: i64 = hours.iter().map(|r| r["games"].as_i64().unwrap()).sum();
    assert_eq!(total, 2, "the bughouse game and user B's game are excluded");

    // User B sees only B's own data.
    let (status, body) = call(&t.app, "GET", "/v1/insights/deep", Some(&other_token), None).await;
    assert_eq!(status, StatusCode::OK, "{body}");
    assert_eq!(body["phases"]["opening"]["moves"], 1, "{body}");
    assert_eq!(body["phases"]["opening"]["blunders"], 1.0);
    assert_eq!(body["hours"][15]["loss"], 1);

    // A user with no games gets 200 with empty phases and zero hours.
    let (status, body) = call(&t.app, "GET", "/v1/insights/deep", Some(&empty_token), None).await;
    assert_eq!(status, StatusCode::OK, "{body}");
    assert_eq!(body["phases"]["endgame"], serde_json::json!({"moves": 0, "accuracy": null, "mistakes": null, "blunders": null}));
    let hours: &Vec<Value> = body["hours"].as_array().unwrap();
    assert_eq!(hours.len(), 24);
    assert!(hours.iter().all(|r| r["games"] == 0));
}
