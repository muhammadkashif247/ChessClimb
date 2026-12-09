//! Migration 0010 (spec 16 §1.1): own puzzles keep one user move, users with no attempts start at their
//! game rating (800 when they have none), and the removed `transfer` weakness key is stripped from profiles. The test DB is already migrated, so the rows are set up first and
//! the migration SQL is run again on them.
mod common;

use common::env;
use serde_json::json;
use uuid::Uuid;

const MIGRATION_0010: &str = include_str!("../migrations/0010_puzzle_trust.sql");

async fn user(pool: &sqlx::PgPool, player: i64, game: Option<i32>, puzzle: f32) -> Uuid {
    sqlx::query_scalar(
        "insert into users (chesscom_player_id, username, game_rating, puzzle_rating) values ($1, $2, $3, $4) returning id",
    )
    .bind(player)
    .bind(format!("migr{player}"))
    .bind(game)
    .bind(puzzle)
    .fetch_one(pool)
    .await
    .expect("insert user")
}

async fn rating(pool: &sqlx::PgPool, id: Uuid) -> f32 {
    sqlx::query_scalar("select puzzle_rating from users where id = $1")
        .bind(id)
        .fetch_one(pool)
        .await
        .expect("fetch rating")
}

async fn weakness_of(pool: &sqlx::PgPool, id: Uuid) -> serde_json::Value {
    sqlx::query_scalar("select weakness from profiles where user_id = $1")
        .bind(id)
        .fetch_one(pool)
        .await
        .expect("fetch weakness")
}

/// The `key` of each entry in a weakness profile's `top`.
fn keys(w: &serde_json::Value) -> Vec<String> {
    w["top"].as_array().map(|a| a.iter().map(|e| e["key"].as_str().unwrap().to_string()).collect()).unwrap_or_default()
}

#[tokio::test]
async fn own_puzzles_keep_one_move_and_unattempted_users_reset_to_game_rating() {
    let t = env("http://unused.invalid").await;
    let fresh = user(&t.pool, 911, Some(1500), 1316.0).await;
    let unrated = user(&t.pool, 912, None, 900.0).await;
    let tried = user(&t.pool, 913, Some(1200), 1100.0).await;
    sqlx::query(
        "insert into puzzles (id, source, fen, moves, has_setup, rating, themes, user_id) values \
         ('own-migr-1', 'own', 'fen', array['e2e4', 'e7e5', 'g1f3'], false, 1800, array['mate'], $1), \
         ('lp-migr-1', 'lichess', 'fen', array['e2e4', 'e7e5', 'g1f3'], true, 1200, array['mate'], null)",
    )
    .bind(fresh)
    .execute(&t.pool)
    .await
    .expect("insert puzzles");
    sqlx::query(
        "insert into puzzle_attempts (user_id, puzzle_id, solved, ms, rating_before, rating_after) \
         values ($1, 'lp-x', true, 1000, 1100, 1110)",
    )
    .bind(tried)
    .execute(&t.pool)
    .await
    .expect("insert attempt");

    let weakness = |top: serde_json::Value| json!({"computed": "kept", "top": top}).to_string();
    let profile = |id: Uuid, w: String| {
        let pool = t.pool.clone();
        async move {
            sqlx::query("insert into profiles (user_id, all_games, weakness, computed_at) values ($1, '{}'::jsonb, $2::jsonb, now())")
                .bind(id)
                .bind(w)
                .execute(&pool)
                .await
                .expect("insert profile");
        }
    };
    let mixed = user(&t.pool, 914, None, 1000.0).await;
    profile(
        mixed,
        weakness(json!([
            {"key": "hangingPiece", "score": 1.0, "evidence": "50% of losses"},
            {"key": "transfer", "score": 0.9, "evidence": "x"},
            {"key": "endgame", "score": 0.5, "evidence": "y"}
        ])),
    )
    .await;
    let only = user(&t.pool, 915, None, 1000.0).await;
    profile(only, weakness(json!([{"key": "transfer", "score": 0.9, "evidence": "x"}]))).await;
    let empty = user(&t.pool, 916, None, 1000.0).await;
    profile(empty, weakness(json!([]))).await;
    let missing = user(&t.pool, 917, None, 1000.0).await;
    profile(missing, json!({"computed": "kept"}).to_string()).await;

    sqlx::raw_sql(MIGRATION_0010).execute(&t.pool).await.expect("run migration 0010");

    let moves: Vec<String> = sqlx::query_scalar("select moves from puzzles where id = 'own-migr-1'")
        .fetch_one(&t.pool)
        .await
        .expect("fetch own puzzle");
    assert_eq!(moves, vec!["e2e4"], "own puzzles are one user move");
    let lichess: Vec<String> = sqlx::query_scalar("select moves from puzzles where id = 'lp-migr-1'")
        .fetch_one(&t.pool)
        .await
        .expect("fetch library puzzle");
    assert_eq!(lichess.len(), 3, "library puzzles are not trimmed");

    assert_eq!(rating(&t.pool, fresh).await, 1500.0, "no attempts: game rating");
    assert_eq!(rating(&t.pool, unrated).await, 800.0, "no attempts and no game rating: 800");
    assert_eq!(rating(&t.pool, tried).await, 1100.0, "users with attempts keep their rating");

    let mixed = weakness_of(&t.pool, mixed).await;
    assert_eq!(keys(&mixed), vec!["hangingPiece", "endgame"], "transfer is removed, order kept");
    assert_eq!(mixed["computed"], "kept", "other fields stay intact");
    assert_eq!(mixed["top"][0]["evidence"], "50% of losses", "other entry fields stay intact");
    let only = weakness_of(&t.pool, only).await;
    assert_eq!(keys(&only), Vec::<String>::new(), "a top with only transfer becomes empty");
    let empty = weakness_of(&t.pool, empty).await;
    assert_eq!(empty["top"], json!([]), "an empty top stays empty");
    let missing = weakness_of(&t.pool, missing).await;
    assert_eq!(missing, json!({"computed": "kept"}), "a profile without top is left alone");
}
