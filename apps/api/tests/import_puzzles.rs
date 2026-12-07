// Runs the real import_puzzles binary against a Postgres container, using the E2E fixture CSV.
use std::{fs::File, path::PathBuf, process::Command};

use sqlx::{PgPool, Row};

mod common;
use common::start_postgres;

fn fixture_csv() -> PathBuf {
    PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../../e2e/fixtures/puzzles.csv")
}

fn run_import(database_url: &str, min_plays: &str) -> String {
    run_import_max(database_url, min_plays, None)
}

/// Runs the binary; `max` sets IMPORT_MAX, otherwise the default cap applies.
fn run_import_max(database_url: &str, min_plays: &str, max: Option<&str>) -> String {
    let file = File::open(fixture_csv()).expect("open e2e/fixtures/puzzles.csv");
    let mut cmd = Command::new(env!("CARGO_BIN_EXE_import_puzzles"));
    cmd.env("DATABASE_URL", database_url).env("IMPORT_MIN_PLAYS", min_plays).stdin(file);
    cmd.env_remove("IMPORT_MAX");
    if let Some(max) = max {
        cmd.env("IMPORT_MAX", max);
    }
    let out = cmd.output().expect("run import_puzzles");
    let stderr = String::from_utf8_lossy(&out.stderr).into_owned();
    assert!(out.status.success(), "import_puzzles failed: {stderr}");
    stderr
}

async fn lichess_count(pool: &PgPool) -> i64 {
    sqlx::query_scalar("select count(*) from puzzles where source = 'lichess'")
        .fetch_one(pool)
        .await
        .expect("count puzzles")
}

#[tokio::test]
async fn imports_fixture_csv_and_rerun_adds_nothing() {
    let (_pg, url, pool) = start_postgres().await;
    sqlx::migrate!("./migrations").run(&pool).await.expect("run migrations");

    let stderr = run_import(&url, "0");
    assert!(stderr.contains("kept 200"), "summary: {stderr}");
    assert_eq!(lichess_count(&pool).await, 200);

    let row = sqlx::query(
        "select fen, moves, has_setup, rating, themes, popularity, source \
         from puzzles where id = '00008'",
    )
    .fetch_one(&pool)
    .await
    .expect("fixture puzzle 00008");
    assert_eq!(row.get::<String, _>("fen"), "r6k/pp2r2p/4Rp1Q/3p4/8/1N1P2R1/PqP2bPP/7K b - - 0 24");
    assert_eq!(row.get::<Vec<String>, _>("moves"), ["f2g3", "e6e7", "b2b1", "b3c1", "b1c1", "h6c1"]);
    assert!(row.get::<bool, _>("has_setup"));
    assert_eq!(row.get::<i32, _>("rating"), 1866);
    assert_eq!(row.get::<i32, _>("popularity"), 95);
    assert_eq!(row.get::<String, _>("source"), "lichess");
    let themes: Vec<String> = row.get("themes");
    assert!(themes.iter().any(|t| t == "hangingPiece"), "themes: {themes:?}");
    assert!(themes.iter().any(|t| t == "crushing"), "themes: {themes:?}");

    // A second run must not duplicate rows (temp table + on conflict do nothing).
    run_import(&url, "0");
    assert_eq!(lichess_count(&pool).await, 200);
}

#[tokio::test]
async fn import_max_caps_the_kept_rows() {
    let (_pg, url, pool) = start_postgres().await;
    sqlx::migrate!("./migrations").run(&pool).await.expect("run migrations");

    let stderr = run_import_max(&url, "0", Some("5"));
    assert!(stderr.contains("kept 5"), "summary: {stderr}");
    assert_eq!(lichess_count(&pool).await, 5);
}
