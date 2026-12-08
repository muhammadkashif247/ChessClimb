//! Storage diet (spec 02, spec 09): a sync round analyses only the newest 100 games, and the daily cron
//! drops the moves, clocks and move analysis of games outside each user's newest 100.
mod common;
#[path = "training/seed.rs"]
mod seed;

use api::chesscom::dto::StatsDoc;
use api::sync::refresh;
use axum::http::StatusCode;
use chrono::Utc;
use common::chesscom::{game, month_path, previous_month};
use common::{call, env, env_with};
use http_body_util::BodyExt;
use serde_json::{json, Value};
use sqlx::PgPool;
use tower::ServiceExt;
use uuid::Uuid;
use wiremock::{
    matchers::{method, path},
    Mock, MockServer, ResponseTemplate,
};

/// Mounts the chess.com profile, stats and one past month of `count` games (newest first) for `kashifrb`.
async fn mount_month(server: &MockServer, count: i64) {
    let (y, m) = previous_month();
    let now = Utc::now().timestamp();
    let games: Vec<Value> = (0..count)
        .map(|i| game(&format!("g{i:03}"), now - 86_400 * 2 - i * 600))
        .collect();
    let url = format!("https://api.chess.com{}", month_path((y, m)));
    Mock::given(method("GET"))
        .and(path("/pub/player/kashifrb/games/archives"))
        .respond_with(ResponseTemplate::new(200).set_body_json(json!({"archives": [url]})))
        .mount(server)
        .await;
    Mock::given(method("GET"))
        .and(path("/pub/player/kashifrb"))
        .respond_with(ResponseTemplate::new(200).set_body_json(json!({"player_id": 9001, "username": "KashifRB"})))
        .mount(server)
        .await;
    Mock::given(method("GET"))
        .and(path("/pub/player/kashifrb/stats"))
        .respond_with(ResponseTemplate::new(200).set_body_json(json!({"chess_rapid": {"last": {"rating": 900}}})))
        .mount(server)
        .await;
    Mock::given(method("GET"))
        .and(path(month_path((y, m))))
        .respond_with(ResponseTemplate::new(200).set_body_json(json!({"games": games})))
        .mount(server)
        .await;
}

async fn user_with_chesscom(pool: &PgPool, player_id: i64, username: &str) -> Uuid {
    sqlx::query_scalar(
        "insert into users (chesscom_player_id, username, game_rating, primary_time_class) \
         values ($1, $2, 900, 'rapid') returning id",
    )
    .bind(player_id)
    .bind(username)
    .fetch_one(pool)
    .await
    .expect("insert user")
}

#[tokio::test]
async fn a_round_queues_only_the_newest_100_games_and_skips_the_rest() {
    let server = MockServer::start().await;
    let t = env(&server.uri()).await;
    let user = user_with_chesscom(&t.pool, 9001, "kashifrb").await;
    let token = seed::sign_in(&t.pool, user, "diet-token").await;
    mount_month(&server, 102).await;

    let (status, step) = call(&t.app, "POST", "/v1/sync/step", Some(&token), Some(json!({"start": true}))).await;
    assert_eq!(status, StatusCode::OK, "{step}");
    let (status, step) = call(&t.app, "POST", "/v1/sync/step", Some(&token), Some(json!({}))).await;
    assert_eq!(status, StatusCode::OK, "{step}");
    assert_eq!(step["done"], true, "{step}");

    let queued: i64 = sqlx::query_scalar("select count(*) from games where user_id = $1 and analysis_status = 'queued'")
        .bind(user)
        .fetch_one(&t.pool)
        .await
        .unwrap();
    assert_eq!(queued, 100, "{step}");
    let mut skipped: Vec<String> = sqlx::query_scalar(
        "select chesscom_uuid from games where user_id = $1 and analysis_status = 'skipped' order by chesscom_uuid",
    )
    .bind(user)
    .fetch_all(&t.pool)
    .await
    .unwrap();
    skipped.sort();
    assert_eq!(skipped, vec!["g100".to_string(), "g101".to_string()]);
    let pgn_columns: i64 = sqlx::query_scalar(
        "select count(*) from information_schema.columns where table_name = 'games' and column_name = 'pgn'",
    )
    .fetch_one(&t.pool)
    .await
    .unwrap();
    assert_eq!(pgn_columns, 0, "the pgn column is gone");
}

/// Two users: `A` has 102 games (the oldest two fall outside its window), `B` has 3 older games that
/// are all inside its own window. Each game has moves, clocks, times and one analysed ply.
async fn seed_two_users(pool: &PgPool) -> (Uuid, Vec<Uuid>, Uuid, Vec<Uuid>) {
    let a = user_with_chesscom(pool, 9101, "usera").await;
    let b = user_with_chesscom(pool, 9102, "userb").await;
    let mut a_games = Vec::new();
    for i in 0..102 {
        a_games.push(seed::game(pool, a, "white", "win", "resigned", &["e2e4", "e7e5"], i).await);
    }
    let mut b_games = Vec::new();
    for i in 0..3 {
        b_games.push(seed::game(pool, b, "white", "win", "resigned", &["e2e4", "e7e5"], 1_000 + i).await);
    }
    sqlx::query("update games set my_clocks = '{5}', my_times = '{2}'").execute(pool).await.unwrap();
    for id in [a_games[0], a_games[101], b_games[2]] {
        seed::analysis(
            pool,
            id,
            seed::Ply { ply: 0, fen: seed::MATE_FEN, best: "d1d8", pv: &["d1d8"], label: "best", before: 50.0, after: 50.0 },
        )
        .await;
    }
    seed::tag(pool, a_games[0], "missed_tactic", 0).await;
    seed::tag(pool, a_games[101], "missed_tactic", 0).await;
    seed::own_puzzle(pool, a, "own-a1", 1200).await;
    sqlx::query("insert into scenarios (user_id, game_id, ply, fen, theme, objective) values ($1, $2, 0, $3, 'convert', 'convert')")
        .bind(a)
        .bind(a_games[101])
        .bind(seed::MATE_FEN)
        .execute(pool)
        .await
        .unwrap();
    (a, a_games, b, b_games)
}

#[tokio::test]
async fn cron_prunes_only_games_outside_each_users_newest_100() {
    let t = env_with("http://unused.invalid", |c| c.cron_secret = "cron-s".into()).await;
    let (a, a_games, _b, b_games) = seed_two_users(&t.pool).await;

    let resp = t
        .app
        .clone()
        .oneshot(
            axum::http::Request::builder()
                .method("GET")
                .uri("/v1/cron/daily")
                .header("authorization", "Bearer cron-s")
                .body(axum::body::Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(resp.status(), StatusCode::OK);
    let _ = resp.into_body().collect().await.unwrap();

    // Game rows and their tags survive for everyone.
    let games: i64 = sqlx::query_scalar("select count(*) from games").fetch_one(&t.pool).await.unwrap();
    assert_eq!(games, 105);
    let tags: i64 = sqlx::query_scalar("select count(*) from game_tags").fetch_one(&t.pool).await.unwrap();
    assert_eq!(tags, 2, "tags of pruned games stay");

    // User A: the two oldest games (index 100 and 101) lost their moves, clocks, times and analysis.
    let pruned: Vec<(Option<Vec<String>>, Option<Vec<f32>>, Option<Vec<f32>>)> =
        sqlx::query_as("select moves_uci, my_clocks, my_times from games where id = any($1) order by end_time desc")
            .bind(vec![a_games[100], a_games[101]])
            .fetch_all(&t.pool)
            .await
            .unwrap();
    assert!(pruned.iter().all(|(m, c, t)| m.is_none() && c.is_none() && t.is_none()));
    let kept: i64 = sqlx::query_scalar("select count(*) from games where user_id = $1 and moves_uci is not null")
        .bind(a)
        .fetch_one(&t.pool)
        .await
        .unwrap();
    assert_eq!(kept, 100);
    let analysis_of = |id: Uuid| {
        let pool = t.pool.clone();
        async move {
            sqlx::query_scalar::<_, i64>("select count(*) from move_analysis where game_id = $1")
                .bind(id)
                .fetch_one(&pool)
                .await
                .unwrap()
        }
    };
    assert_eq!(analysis_of(a_games[0]).await, 1, "a game in the window keeps its analysis");
    assert_eq!(analysis_of(a_games[101]).await, 0, "a pruned game loses its analysis");

    // Own puzzles and scenarios are untouched.
    let own: i64 = sqlx::query_scalar("select count(*) from puzzles where source = 'own' and user_id = $1")
        .bind(a)
        .fetch_one(&t.pool)
        .await
        .unwrap();
    assert_eq!(own, 1);
    let scenarios: i64 = sqlx::query_scalar("select count(*) from scenarios where user_id = $1").bind(a).fetch_one(&t.pool).await.unwrap();
    assert_eq!(scenarios, 1);

    // User B: all three games are in its own window, so nothing of B's is pruned.
    for id in b_games.iter().copied() {
        let (moves, clocks): (Option<Vec<String>>, Option<Vec<f32>>) =
            sqlx::query_as("select moves_uci, my_clocks from games where id = $1").bind(id).fetch_one(&t.pool).await.unwrap();
        assert!(moves.is_some() && clocks.is_some(), "another user's games are untouched");
    }
    assert_eq!(analysis_of(b_games[2]).await, 1);
}

/// A game queued last round that a newer game pushes to rank 101 is skipped by the next round's finish.
#[tokio::test]
async fn a_queued_game_pushed_past_the_window_is_skipped_at_the_next_finish() {
    let t = env("http://unused.invalid").await;
    let user = user_with_chesscom(&t.pool, 9201, "pushed").await;
    let mut games = Vec::new();
    for i in 0..100 {
        games.push(seed::game(&t.pool, user, "white", "win", "resigned", &["e2e4", "e7e5"], i + 1).await);
    }
    sqlx::query("update games set analysis_status = 'queued' where user_id = $1")
        .bind(user)
        .execute(&t.pool)
        .await
        .unwrap();
    let newest = seed::game(&t.pool, user, "white", "win", "resigned", &["e2e4", "e7e5"], 0).await;
    sqlx::query("update games set analysis_status = 'none' where id = $1").bind(newest).execute(&t.pool).await.unwrap();

    let mut conn = t.pool.acquire().await.unwrap();
    refresh::finish(&mut conn, user, &StatsDoc::default(), 1, 1).await.unwrap();
    drop(conn);

    let status = |id: Uuid| {
        let pool = t.pool.clone();
        async move {
            sqlx::query_scalar::<_, String>("select analysis_status from games where id = $1")
                .bind(id)
                .fetch_one(&pool)
                .await
                .unwrap()
        }
    };
    assert_eq!(status(newest).await, "queued", "the newest game is in the window");
    assert_eq!(status(games[0]).await, "queued", "a queued game inside the window stays queued");
    assert_eq!(status(games[99]).await, "skipped", "the oldest game is now rank 101");
}
