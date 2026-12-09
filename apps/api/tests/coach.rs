//! Coach data over HTTP: the player context. No model runs here.
mod common;
#[path = "training/seed.rs"]
mod seed;

use axum::http::StatusCode;
use common::{call, env};
use serde_json::json;

#[tokio::test]
async fn coach_context_is_the_player_context() {
    let t = env("http://unused.invalid").await;
    let user = seed::user(&t.pool, 750_001, Some(488)).await;
    let token = seed::sign_in(&t.pool, user, "context-token").await;
    sqlx::query("insert into profiles (user_id, all_games, weakness, computed_at) values ($1, '{}', $2, now())")
        .bind(user)
        .bind(json!({"top": [{"key": "piece_safety", "score": 0.9, "evidence": "0.9 hung pieces per game"}]}))
        .execute(&t.pool)
        .await
        .unwrap();
    sqlx::query("insert into ladder (user_id, time_class, start_rating, target_rating) values ($1, 'rapid', 488, 500)")
        .bind(user)
        .execute(&t.pool)
        .await
        .unwrap();
    sqlx::query(
        "insert into goals (user_id, week_start, kind, params, title, progress, target) \
         values ($1, $2, 'puzzles_solved', '{}', 'Solve 50 puzzles', 7, 50)",
    )
    .bind(user)
    .bind(api::goals::week::week_start(chrono::Utc::now().date_naive()))
    .execute(&t.pool)
    .await
    .unwrap();
    let game = seed::game(&t.pool, user, "white", "loss", "resigned", &["e2e4", "e7e5"], 3).await;
    seed::tag(&t.pool, game, "hung_piece", 2).await;
    // An older game with a blunder (win drop 50) and a mistake (drop 15), both in the opening.
    let older = seed::game(&t.pool, user, "white", "loss", "resigned", &["e2e4", "e7e5"], 10).await;
    seed::analysis(
        &t.pool,
        older,
        seed::Ply { ply: 4, fen: "fen-blunder", best: "d2d4", pv: &["d2d4"], label: "blunder", before: 60.0, after: 10.0 },
    )
    .await;
    seed::analysis(
        &t.pool,
        older,
        seed::Ply { ply: 6, fen: "fen-mistake", best: "g1f3", pv: &["g1f3"], label: "mistake", before: 55.0, after: 40.0 },
    )
    .await;
    seed::tag(&t.pool, older, "fast_blunder", 4).await;
    sqlx::query("update games set opening = 'Italian Game' where id = $1").bind(older).execute(&t.pool).await.unwrap();

    let (status, body) = call(&t.app, "GET", "/v1/coach/context", Some(&token), None).await;
    assert_eq!(status, StatusCode::OK, "{body}");
    assert_eq!(body["band"], "400-600");
    assert_eq!(body["rating"], 488);
    assert_eq!(body["target"], 500);
    assert_eq!(body["weakness_top"][0]["key"], "piece_safety");
    assert_eq!(body["goals"][0]["title"], "Solve 50 puzzles");
    assert_eq!(body["goals"][0]["progress"], 7);
    assert_eq!(body["recent_games"][0]["result"], "loss");
    assert_eq!(body["recent_games"][0]["tags"], json!(["hung_piece"]));

    // The 8 largest drops: the blunder first, with the tags at its ply and its move number.
    let worst = &body["worst_moves"];
    assert_eq!(worst.as_array().map(Vec::len), Some(2), "{body}");
    assert_eq!(worst[0]["game_id"], older.to_string());
    assert_eq!(worst[0]["opp_username"], "opp");
    assert_eq!(worst[0]["move_no"], 3);
    assert_eq!(worst[0]["played_san"], "played");
    assert_eq!(worst[0]["best_san"], "d2d4");
    assert_eq!(worst[0]["win_before"], 60.0);
    assert_eq!(worst[0]["win_after"], 10.0);
    assert_eq!(worst[0]["tags"], json!(["fast_blunder"]));
    assert_eq!(worst[1]["move_no"], 4);
    assert!(worst[1]["end_time"].is_string(), "{body}");

    // The top opening mistakes: both are early, one per position.
    let mistakes = &body["opening_mistakes"];
    assert_eq!(mistakes[0]["opening"], "Italian Game");
    assert_eq!(mistakes[0]["color"], "white");
    assert_eq!(mistakes[0]["count"], 1);
    assert_eq!(mistakes.as_array().map(Vec::len), Some(2), "{body}");

    let (status, _) = call(&t.app, "GET", "/v1/coach/messages", Some(&token), None).await;
    assert_eq!(status, StatusCode::NOT_FOUND, "the chat endpoints are gone");
}
