//! Migration 0011 (spec 16 §1.6): duplicate weekly goals are deleted, keeping the row with the most progress
//! per `(user_id, week_start, kind)` (lowest id breaks ties), and the unique index is added. The test DB is
//! already migrated, so the index is dropped, duplicates are inserted, and the migration SQL runs again.
mod common;

use common::env;
use uuid::Uuid;

const MIGRATION_0011: &str = include_str!("../migrations/0011_goal_unique.sql");

async fn goal(pool: &sqlx::PgPool, user: Uuid, week: &str, kind: &str, progress: i32, status: &str) -> Uuid {
    sqlx::query_scalar(
        "insert into goals (user_id, week_start, kind, params, title, target, progress, status) \
         values ($1, $2::date, $3, '{}', 'Goal', 50, $4, $5) returning id",
    )
    .bind(user)
    .bind(week)
    .bind(kind)
    .bind(progress)
    .bind(status)
    .fetch_one(pool)
    .await
    .expect("insert goal")
}

#[tokio::test]
async fn duplicate_goals_keep_the_most_progress_and_the_unique_index_blocks_new_ones() {
    let t = env("http://unused.invalid").await;
    let user: Uuid = sqlx::query_scalar(
        "insert into users (chesscom_player_id, username) values (911, 'dupes') returning id",
    )
    .fetch_one(&t.pool)
    .await
    .expect("insert user");
    sqlx::query("drop index goals_user_week_kind").execute(&t.pool).await.expect("drop index");
    // Three puzzle goals: the 'done' one with the most progress must survive, whatever its id.
    goal(&t.pool, user, "2026-12-07", "puzzles_solved", 10, "active").await;
    let best = goal(&t.pool, user, "2026-12-07", "puzzles_solved", 50, "done").await;
    goal(&t.pool, user, "2026-12-07", "puzzles_solved", 20, "active").await;
    // A different kind in the same week is not a duplicate.
    let other = goal(&t.pool, user, "2026-12-07", "scenarios_passed", 1, "active").await;
    // Equal progress: the lowest id survives.
    let tie_a = goal(&t.pool, user, "2026-12-14", "scenarios_passed", 4, "active").await;
    let tie_b = goal(&t.pool, user, "2026-12-14", "scenarios_passed", 4, "active").await;
    let lowest_tie = tie_a.min(tie_b);

    sqlx::raw_sql(MIGRATION_0011).execute(&t.pool).await.expect("run migration 0011");

    let puzzles: Vec<Uuid> = sqlx::query_scalar(
        "select id from goals where user_id = $1 and kind = 'puzzles_solved'",
    )
    .bind(user)
    .fetch_all(&t.pool)
    .await
    .expect("kept puzzle goals");
    assert_eq!(puzzles, vec![best], "the most progressed goal survives");
    let kept_other: Vec<Uuid> = sqlx::query_scalar("select id from goals where id = $1")
        .bind(other)
        .fetch_all(&t.pool)
        .await
        .expect("other kind");
    assert_eq!(kept_other, vec![other], "another kind in the same week is kept");
    let ties: Vec<Uuid> = sqlx::query_scalar(
        "select id from goals where user_id = $1 and week_start = '2026-12-14'::date",
    )
    .bind(user)
    .fetch_all(&t.pool)
    .await
    .expect("tie goals");
    assert_eq!(ties, vec![lowest_tie], "on equal progress the lowest id survives");
    let total: i64 = sqlx::query_scalar("select count(*) from goals where user_id = $1").bind(user).fetch_one(&t.pool).await.unwrap();
    assert_eq!(total, 3);

    let duplicate = sqlx::query(
        "insert into goals (user_id, week_start, kind, params, title, target) \
         values ($1, '2026-12-07', 'puzzles_solved', '{}', 'again', 50)",
    )
    .bind(user)
    .execute(&t.pool)
    .await;
    assert!(duplicate.is_err(), "the unique index rejects a second goal of the kind");
    sqlx::query(
        "insert into goals (user_id, week_start, kind, params, title, target) \
         values ($1, '2026-12-07', 'puzzles_solved', '{}', 'again', 50) on conflict do nothing",
    )
    .bind(user)
    .execute(&t.pool)
    .await
    .expect("on conflict do nothing is quiet");
}
