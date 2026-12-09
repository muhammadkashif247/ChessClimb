//! `GET /v1/habits` (spec 16 §2.4): counts over the newest 100 chess games, the recent and prior shares,
//! the top 3, and scoping to the owner.
mod common;
#[path = "training/seed.rs"]
mod seed;

use axum::http::StatusCode;
use common::{call, env};

/// Seeds 120 chess games for `user`, newest first (`rn` 1 is the newest), with the tags below.
async fn seed_history(t: &common::TestEnv, user: uuid::Uuid) {
    for rn in 1..=120 {
        // Different hours keep the order stable: rn 1 ended 1 hour ago.
        let game = seed::game(&t.pool, user, "white", "loss", "resigned", &["e2e4", "e7e5"], rn).await;
        if rn <= 70 {
            seed::tag(&t.pool, game, "fast_blunder", -1).await;
        }
        if rn % 2 == 0 && rn <= 20 || (21..=60).contains(&rn) {
            seed::tag(&t.pool, game, "hung_piece", 4).await;
        }
        if rn == 2 {
            // The same tag at two plies counts the game once.
            seed::tag(&t.pool, game, "hung_piece", 8).await;
        }
        if rn <= 30 {
            seed::tag(&t.pool, game, "failed_conversion", 10).await;
        }
        if rn <= 5 {
            seed::tag(&t.pool, game, "opening_error", 6).await;
        }
        if rn <= 3 {
            seed::tag(&t.pool, game, "early_resign", -1).await;
        }
        if rn > 100 {
            // Outside the newest 100: never counted.
            seed::tag(&t.pool, game, "missed_mate", 12).await;
        }
    }
}

#[tokio::test]
async fn habits_count_the_newest_hundred_and_show_the_top_three() {
    let t = env("http://unused.invalid").await;
    let user = seed::user(&t.pool, 760_001, Some(900)).await;
    let other = seed::user(&t.pool, 760_002, Some(900)).await;
    let token = seed::sign_in(&t.pool, user, "habits-token").await;
    seed_history(&t, user).await;
    // Another user's games never count.
    for rn in 1..=5 {
        let g = seed::game(&t.pool, other, "white", "loss", "resigned", &["e2e4"], rn).await;
        seed::tag(&t.pool, g, "fast_blunder", -1).await;
    }

    let (status, body) = call(&t.app, "GET", "/v1/habits", Some(&token), None).await;
    assert_eq!(status, StatusCode::OK, "{body}");
    let items = body["items"].as_array().expect("items");
    let tags: Vec<&str> = items.iter().map(|i| i["tag"].as_str().unwrap()).collect();
    assert_eq!(tags, ["fast_blunder", "hung_piece", "failed_conversion"], "{body}");

    // 70 games; all 20 newest and 50 of the 80 after them.
    assert_eq!(items[0]["games"], 70);
    assert_eq!(items[0]["recent"], 1.0);
    assert!((items[0]["prior"].as_f64().unwrap() - 50.0 / 80.0).abs() < 1e-9, "{body}");
    assert_eq!(items[0]["practice"], "/puzzles");

    // hung_piece: 10 of the newest 20 (rn 2 counted once), and 40 of games 21-100.
    assert_eq!(items[1]["games"], 50, "{body}");
    assert!((items[1]["recent"].as_f64().unwrap() - 0.5).abs() < 1e-9, "{body}");
    assert!((items[1]["prior"].as_f64().unwrap() - 0.5).abs() < 1e-9, "{body}");
    assert_eq!(items[1]["practice"], "/drill");

    // failed_conversion: rn 1-30, so 20 of the newest games and 10 of games 21-100.
    assert_eq!(items[2]["games"], 30);
    assert_eq!(items[2]["practice"], "/scenarios");
}

#[tokio::test]
async fn a_habit_with_no_games_is_left_out_and_a_new_user_has_none() {
    let t = env("http://unused.invalid").await;
    let user = seed::user(&t.pool, 760_003, Some(900)).await;
    let token = seed::sign_in(&t.pool, user, "habits-empty").await;
    let (status, body) = call(&t.app, "GET", "/v1/habits", Some(&token), None).await;
    assert_eq!(status, StatusCode::OK, "{body}");
    assert_eq!(body, serde_json::json!({"items": []}));

    // Only a missed mate outside the newest 100 games: no items.
    for rn in 1..=101 {
        let g = seed::game(&t.pool, user, "white", "loss", "resigned", &["e2e4"], rn).await;
        if rn == 101 {
            seed::tag(&t.pool, g, "missed_mate", 2).await;
        }
    }
    let (_, body) = call(&t.app, "GET", "/v1/habits", Some(&token), None).await;
    assert_eq!(body, serde_json::json!({"items": []}), "{body}");

    let (status, _) = call(&t.app, "GET", "/v1/habits", None, None).await;
    assert_eq!(status, StatusCode::UNAUTHORIZED);
}
