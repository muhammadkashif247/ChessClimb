//! `GET /v1/games`: the per-game accuracy, mistake and blunder counts and the reviewed flag (spec 17).
mod common;
#[path = "training/seed.rs"]
mod seed;

use axum::http::StatusCode;
use common::{call, env};
use seed::Ply;
use serde_json::Value;
use sqlx::PgPool;
use uuid::Uuid;

/// The per-move accuracy formula, as the review page and `GameSummary` define it.
fn move_accuracy(before: f64, after: f64) -> f64 {
    (103.1668 * (-0.04354 * (before - after)).exp() - 3.1669).clamp(0.0, 100.0)
}

/// The list row for `game` on the user's first page of `GET /v1/games`.
async fn row_for(app: &axum::Router, token: &str, game: Uuid) -> Value {
    let (status, body) = call(app, "GET", "/v1/games?per_page=100", Some(token), None).await;
    assert_eq!(status, StatusCode::OK, "{body}");
    body["items"]
        .as_array()
        .expect("items")
        .iter()
        .find(|row| row["id"] == game.to_string())
        .cloned()
        .unwrap_or_else(|| panic!("game {game} not in the list: {body}"))
}

async fn insert_game_with_moves(pool: &PgPool, user: Uuid, hours_ago: i64) -> Uuid {
    seed::game(pool, user, "white", "win", "checkmated", &["e2e4", "e7e5"], hours_ago).await
}

#[tokio::test]
async fn analysed_game_reports_accuracy_counts_and_reviewed() {
    let t = env("http://unused.invalid").await;
    let user = seed::user(&t.pool, 1, None).await;
    let token = seed::sign_in(&t.pool, user, "games-list-token").await;
    let game = insert_game_with_moves(&t.pool, user, 1).await;

    // (before, after, label): one mistake, one blunder, one good move and one move that gained win chance.
    let rows = [(50.0, 40.0, "mistake"), (60.0, 58.0, "good"), (70.0, 50.0, "blunder"), (50.0, 60.0, "best")];
    for (ply, (before, after, label)) in rows.iter().enumerate() {
        seed::analysis(
            &t.pool,
            game,
            Ply {
                ply: ply as i32,
                fen: "8/8/8/8/8/8/8/8 w - - 0 1",
                best: "e2e4",
                pv: &["e2e4"],
                label,
                before: *before,
                after: *after,
            },
        )
        .await;
    }
    let expected = rows.iter().map(|(b, a, _)| move_accuracy(*b, *a)).sum::<f64>() / rows.len() as f64;

    let row = row_for(&t.app, &token, game).await;
    let accuracy = row["accuracy"].as_f64().expect("accuracy is a number");
    assert!((accuracy - expected).abs() < 1e-6, "accuracy {accuracy} vs expected {expected}");
    assert_eq!(row["mistakes"], 1);
    assert_eq!(row["blunders"], 1);
    assert_eq!(row["reviewed"], false);

    sqlx::query("update games set reviewed_at = now() where id = $1")
        .bind(game)
        .execute(&t.pool)
        .await
        .unwrap();
    assert_eq!(row_for(&t.app, &token, game).await["reviewed"], true);
}

#[tokio::test]
async fn game_without_analysis_has_null_accuracy_and_zero_counts() {
    let t = env("http://unused.invalid").await;
    let user = seed::user(&t.pool, 2, None).await;
    let token = seed::sign_in(&t.pool, user, "games-list-bare").await;
    let game = insert_game_with_moves(&t.pool, user, 1).await;

    let row = row_for(&t.app, &token, game).await;
    assert!(row["accuracy"].is_null(), "accuracy: {row}");
    assert_eq!(row["mistakes"], 0);
    assert_eq!(row["blunders"], 0);
    assert_eq!(row["reviewed"], false);
}

#[tokio::test]
async fn another_users_games_are_not_listed() {
    let t = env("http://unused.invalid").await;
    let me = seed::user(&t.pool, 3, None).await;
    let other = seed::user(&t.pool, 4, None).await;
    let token = seed::sign_in(&t.pool, other, "games-list-other").await;
    let mine = insert_game_with_moves(&t.pool, me, 1).await;
    seed::analysis(
        &t.pool,
        mine,
        Ply { ply: 0, fen: "8/8/8/8/8/8/8/8 w - - 0 1", best: "e2e4", pv: &["e2e4"], label: "blunder", before: 80.0, after: 20.0 },
    )
    .await;

    let (status, body) = call(&t.app, "GET", "/v1/games", Some(&token), None).await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(body["total"], 0, "another user's game is not listed: {body}");
    assert!(body["items"].as_array().unwrap().is_empty());
}
