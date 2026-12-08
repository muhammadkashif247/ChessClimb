//! Coach data over HTTP: the player context and the facts for one analysed move. No model runs here.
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

    let (status, _) = call(&t.app, "GET", "/v1/coach/messages", Some(&token), None).await;
    assert_eq!(status, StatusCode::NOT_FOUND, "the chat endpoints are gone");
}

#[tokio::test]
async fn facts_describe_one_analysed_move_of_the_owner() {
    let t = env("http://unused.invalid").await;
    let user = seed::user(&t.pool, 750_002, Some(488)).await;
    let other = seed::user(&t.pool, 750_003, Some(488)).await;
    let token = seed::sign_in(&t.pool, user, "facts-token").await;
    let other_token = seed::sign_in(&t.pool, other, "facts-other").await;
    let game = seed::game(&t.pool, user, "white", "loss", "checkmated", &["e2e4", "e7e5"], 2).await;
    let mate = seed::Ply {
        ply: 2,
        fen: seed::MATE_FEN,
        best: "d1d8",
        pv: &["Rd8#"],
        label: "blunder",
        before: 60.0,
        after: 5.0,
    };
    seed::analysis(&t.pool, game, mate).await;
    seed::tag(&t.pool, game, "missed_mate", 2).await;

    let uri = format!("/v1/games/{game}/facts/2");
    let (status, facts) = call(&t.app, "GET", &uri, Some(&token), None).await;
    assert_eq!(status, StatusCode::OK, "{facts}");
    assert_eq!(facts["fen"], seed::MATE_FEN);
    assert_eq!(facts["side"], "white");
    assert_eq!(facts["move_number"], 1, "the fen's fullmove counter");
    assert_eq!(facts["best_san"], "Rd8#");
    assert_eq!(facts["label"], "blunder");
    assert_eq!(facts["tags"], json!(["missed_mate"]));
    assert_eq!(facts["player_band"], "400-600");
    assert!(facts["board_ascii"].as_str().unwrap().lines().count() == 8);
    assert!(facts["eval_before"].is_string() && facts["eval_after"].is_string());

    let (status, _) = call(&t.app, "GET", &uri, Some(&other_token), None).await;
    assert_eq!(status, StatusCode::NOT_FOUND, "another user's game");
    let (status, _) = call(&t.app, "GET", &format!("/v1/games/{game}/facts/0"), Some(&token), None).await;
    assert_eq!(status, StatusCode::NOT_FOUND, "a ply that was not analysed");
    let (status, _) = call(&t.app, "POST", &format!("/v1/games/{game}/explain/2"), Some(&token), None).await;
    assert_eq!(status, StatusCode::NOT_FOUND, "the explain POST is gone");
}
