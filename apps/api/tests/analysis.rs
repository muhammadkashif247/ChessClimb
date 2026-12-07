//! End-to-end analysis: the e2e fixture player is synced through the real sync code (chess.com served
//! by wiremock), analysed at depth 6 by the local Stockfish, then checked through the HTTP API.
//! Needs Docker (Postgres) and a `stockfish` binary; skips with a message when Stockfish is missing.
mod common;

use api::{auth::codes::hash_token, jobs, sync};
use axum::http::StatusCode;
use common::{call, env, TestEnv};
use serde_json::{json, Value};
use sqlx::PgPool;
use uuid::Uuid;
use wiremock::{
    matchers::{method, path},
    Mock, MockServer, ResponseTemplate,
};

const USER: &str = "e2e_player";
const FIXTURES: &str = concat!(env!("CARGO_MANIFEST_DIR"), "/../../e2e/fixtures/chesscom/e2e_player");
const LABELS: [&str; 5] = ["best", "good", "inaccuracy", "mistake", "blunder"];
const TAGS: [&str; 9] = [
    "hung_piece",
    "missed_mate",
    "missed_tactic",
    "opening_error",
    "fast_blunder",
    "early_resign",
    "failed_conversion",
    "unused_clock_loss",
    "early_loss",
];

fn fixture(relative: &str) -> String {
    std::fs::read_to_string(format!("{FIXTURES}/{relative}")).expect("fixture file")
}

fn json_file(relative: &str) -> ResponseTemplate {
    ResponseTemplate::new(200).set_body_string(fixture(relative))
}

/// chess.com for the fixture player: archive index, stats and three monthly archives.
async fn serve_chesscom(server: &MockServer) {
    let routes = [
        (format!("/pub/player/{USER}/games/archives"), "archives.json".to_string()),
        (format!("/pub/player/{USER}/stats"), "stats.json".to_string()),
    ];
    for (route, file) in routes {
        Mock::given(method("GET"))
            .and(path(route))
            .respond_with(json_file(&file))
            .mount(server)
            .await;
    }
    for month in ["02", "03", "04"] {
        Mock::given(method("GET"))
            .and(path(format!("/pub/player/{USER}/games/2025/{month}")))
            .respond_with(json_file(&format!("games/2025/{month}.json")))
            .mount(server)
            .await;
    }
}

async fn insert_user(pool: &PgPool, player_id: i64, username: &str) -> Uuid {
    sqlx::query_scalar("insert into users (chesscom_player_id, username) values ($1, $2) returning id")
        .bind(player_id)
        .bind(username)
        .fetch_one(pool)
        .await
        .expect("insert user")
}

/// Stores a session for `user` and returns its bearer token.
async fn sign_in(pool: &PgPool, user: Uuid, token: &str) -> String {
    sqlx::query("insert into sessions (token_hash, user_id, expires_at) values ($1, $2, now() + interval '1 day')")
        .bind(hash_token(token))
        .bind(user)
        .execute(pool)
        .await
        .expect("insert session");
    token.to_string()
}

async fn count(pool: &PgPool, sql: &str, user: Uuid) -> i64 {
    sqlx::query_scalar(sql).bind(user).fetch_one(pool).await.expect("count query")
}

/// Runs the sync and every job it queues, until the queue has nothing due.
async fn sync_and_analyse(t: &TestEnv, user: Uuid) {
    sync::sync_full(&t.state, user).await.expect("sync_full");
    while jobs::process_next(&t.state).await.expect("job runner") {}
}

#[tokio::test]
async fn analysis_fills_moves_tags_and_profile_and_scopes_game_access() {
    if api::engine::EnginePool::new("stockfish", 1).lease().await.is_err() {
        eprintln!("skipping analysis test: no stockfish on PATH");
        return;
    }
    let server = MockServer::start().await;
    serve_chesscom(&server).await;
    let t = env(&server.uri()).await;
    let user = insert_user(&t.pool, 900_001, USER).await;
    let other = insert_user(&t.pool, 900_002, "someone_else").await;
    let token = sign_in(&t.pool, user, "owner-token").await;
    let other_token = sign_in(&t.pool, other, "other-token").await;

    sync_and_analyse(&t, user).await;

    // Every chess game is analysed: the latest 100 by the foreground job, the rest by background.
    let total = count(&t.pool, "select count(*) from games where user_id = $1 and rules = 'chess'", user).await;
    let done = count(
        &t.pool,
        "select count(*) from games where user_id = $1 and rules = 'chess' and analysis_status = 'done'",
        user,
    )
    .await;
    assert_eq!(total, 113);
    assert_eq!(done, total);
    let latest_done = count(
        &t.pool,
        "with ranked as (select analysis_status, row_number() over (order by end_time desc, id) rn \
         from games where user_id = $1 and rules = 'chess') \
         select count(*) from ranked where rn <= 100 and analysis_status = 'done'",
        user,
    )
    .await;
    assert_eq!(latest_done, 100);

    // Move rows: only the user's own plies (white on even plies, black on odd).
    let moves = count(
        &t.pool,
        "select count(*) from move_analysis m join games g on g.id = m.game_id where g.user_id = $1",
        user,
    )
    .await;
    assert!(moves > 1000, "expected many user moves, got {moves}");
    let wrong_side = count(
        &t.pool,
        "select count(*) from move_analysis m join games g on g.id = m.game_id where g.user_id = $1 \
         and ((g.color = 'white') <> (m.ply % 2 = 0))",
        user,
    )
    .await;
    assert_eq!(wrong_side, 0);
    let labels: Vec<String> = sqlx::query_scalar(
        "select distinct m.label from move_analysis m join games g on g.id = m.game_id where g.user_id = $1",
    )
    .bind(user)
    .fetch_all(&t.pool)
    .await
    .unwrap();
    assert!(labels.iter().all(|l| LABELS.contains(&l.as_str())), "labels {labels:?}");

    // Tags: known names only, and the fixture's resignations produce some.
    let tags: Vec<String> = sqlx::query_scalar(
        "select distinct t.tag from game_tags t join games g on g.id = t.game_id where g.user_id = $1",
    )
    .bind(user)
    .fetch_all(&t.pool)
    .await
    .unwrap();
    assert!(!tags.is_empty());
    assert!(tags.iter().all(|t| TAGS.contains(&t.as_str())), "tags {tags:?}");

    // Weakness profile: the 100 latest rapid games, band 400-600 for rating 583 in stats.json.
    let weakness: Value = sqlx::query_scalar("select weakness from profiles where user_id = $1")
        .bind(user)
        .fetch_one(&t.pool)
        .await
        .unwrap();
    assert_eq!(weakness["games"], 100);
    assert_eq!(weakness["band"], "400-600");
    assert!(weakness["metrics"]["hung_pieces_per_game"].is_number());
    assert!(weakness["top"].as_array().unwrap().len() <= 3);

    // API: sync status, the filtered list, and game detail with ownership.
    let (status, body) = call(&t.app, "GET", "/v1/sync/status", Some(token.as_str()), None).await;
    assert_eq!(status, StatusCode::OK, "{body}");
    assert_eq!(body["analysis"], json!({"done": 100, "total": 100, "background_remaining": 0}));

    let (status, body) = call(&t.app, "GET", "/v1/games?filter=analysed&per_page=5", Some(token.as_str()), None).await;
    assert_eq!(status, StatusCode::OK, "{body}");
    assert_eq!(body["total"], total);
    assert_eq!(body["items"].as_array().unwrap().len(), 5);
    let game_id = body["items"][0]["id"].as_str().unwrap().to_string();

    let (status, body) = call(&t.app, "GET", &format!("/v1/games/{game_id}"), Some(token.as_str()), None).await;
    assert_eq!(status, StatusCode::OK, "{body}");
    assert_eq!(body["moves_san"].as_array().unwrap().len(), body["ply_count"].as_u64().unwrap() as usize);
    assert!(!body["analysis"].as_array().unwrap().is_empty());
    assert_eq!(body["start_fen"], api::analysis::san::START_FEN);
    let reviewed: bool = sqlx::query_scalar("select reviewed_at is not null from games where id = $1")
        .bind(Uuid::parse_str(&game_id).unwrap())
        .fetch_one(&t.pool)
        .await
        .unwrap();
    assert!(reviewed, "opening the game sets reviewed_at");
    // A second open keeps the first review time.
    let first_review: chrono::DateTime<chrono::Utc> = sqlx::query_scalar("select now() - interval '2 days'")
        .fetch_one(&t.pool)
        .await
        .unwrap();
    sqlx::query("update games set reviewed_at = $2 where id = $1")
        .bind(Uuid::parse_str(&game_id).unwrap())
        .bind(first_review)
        .execute(&t.pool)
        .await
        .unwrap();
    let (status, _) = call(&t.app, "GET", &format!("/v1/games/{game_id}"), Some(token.as_str()), None).await;
    assert_eq!(status, StatusCode::OK);
    let kept: chrono::DateTime<chrono::Utc> = sqlx::query_scalar("select reviewed_at from games where id = $1")
        .bind(Uuid::parse_str(&game_id).unwrap())
        .fetch_one(&t.pool)
        .await
        .unwrap();
    assert_eq!(kept, first_review, "reviewed_at is kept on reopen");

    let (status, body) = call(&t.app, "GET", &format!("/v1/games/{game_id}"), Some(other_token.as_str()), None).await;
    assert_eq!(status, StatusCode::NOT_FOUND, "{body}");
    assert_eq!(body["error"]["code"], "not_found");
}
