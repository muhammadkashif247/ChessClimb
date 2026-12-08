//! Migration 0009 (spec 14 §3): the weekly `repertoire_games` goal becomes `clean_opening_games`. The test
//! DB is already migrated, so the goal row is inserted first and the migration SQL is run again on it.
mod common;

use common::env;
use uuid::Uuid;

const MIGRATION_0009: &str = include_str!("../migrations/0009_clean_opening_goal.sql");

#[tokio::test]
async fn repertoire_goal_is_renamed_to_clean_opening_games() {
    let t = env("http://unused.invalid").await;
    let user: Uuid = sqlx::query_scalar(
        "insert into users (chesscom_player_id, username) values (901, 'migr') returning id",
    )
    .fetch_one(&t.pool)
    .await
    .expect("insert user");
    sqlx::query(
        "insert into goals (user_id, week_start, kind, params, title, target) \
         values ($1, '2026-12-07', 'repertoire_games', '{\"x\": 1}', 'Stay in your repertoire', 5)",
    )
    .bind(user)
    .execute(&t.pool)
    .await
    .expect("insert old goal");

    sqlx::raw_sql(MIGRATION_0009).execute(&t.pool).await.expect("run migration 0009");

    let (kind, title, params): (String, String, serde_json::Value) =
        sqlx::query_as("select kind, title, params from goals where user_id = $1")
            .bind(user)
            .fetch_one(&t.pool)
            .await
            .expect("fetch goal");
    assert_eq!(kind, "clean_opening_games");
    assert_eq!(title, "Play 5 games with no opening mistakes");
    assert_eq!(params, serde_json::json!({}));
}
