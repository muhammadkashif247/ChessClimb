mod common;
#[path = "training/seed.rs"]
mod seed;

use api::auth::codes::{hash_token, session_token};
use axum::http::StatusCode;
use common::{call, env};
use serde_json::Value;
use sqlx::PgPool;
use uuid::Uuid;

const UNREACHABLE: &str = "http://127.0.0.1:9";

async fn user(pool: &PgPool) -> Uuid {
    sqlx::query_scalar(
        "insert into users (chesscom_player_id, username, game_rating, primary_time_class) \
         values (7001, 'progress_user', 800, 'rapid') returning id",
    )
    .fetch_one(pool)
    .await
    .expect("insert user")
}

async fn sign_in(pool: &PgPool, uid: Uuid) -> String {
    let token = session_token();
    sqlx::query("insert into sessions (token_hash, user_id, expires_at) values ($1, $2, now() + interval '1 day')")
        .bind(hash_token(&token))
        .bind(uid)
        .execute(pool)
        .await
        .expect("insert session");
    token
}

/// An analysed rapid loss that ended `hours_ago` hours before now, with one blunder taking 4 s.
async fn analysed_loss(pool: &PgPool, uid: Uuid, hours_ago: i32, hung: bool) {
    let game: Uuid = sqlx::query_scalar(
        "insert into games (user_id, chesscom_uuid, url, time_class, time_control, rules, rated, end_time, color, \
         my_rating, opp_rating, opp_username, result, my_result_code, opp_result_code, moves_uci, \
         my_times, ply_count, analysis_status) \
         values ($1, $2, 'https://www.chess.com/game/live/x', 'rapid', '600+5', 'chess', true, \
         now() - ($3::int * interval '1 hour'), 'white', 800, 800, 'bob', 'loss', 'checkmated', 'win', \
         '{}'::text[], '{}'::real[], 40, 'done') returning id",
    )
    .bind(uid)
    .bind(Uuid::new_v4().to_string())
    .bind(hours_ago)
    .fetch_one(pool)
    .await
    .expect("insert game");
    sqlx::query(
        "insert into move_analysis (game_id, ply, fen_before, played_uci, played_san, best_uci, best_san, pv_san, \
         win_before, win_after, label, time_spent) \
         values ($1, 10, 'fen', 'e2e4', 'e4', 'd2d4', 'd4', '{}'::text[], 50, 20, 'blunder', 4.0)",
    )
    .bind(game)
    .execute(pool)
    .await
    .expect("insert move");
    if hung {
        sqlx::query("insert into game_tags (game_id, tag, ply) values ($1, 'hung_piece', 10)")
            .bind(game)
            .execute(pool)
            .await
            .expect("insert tag");
    }
}

fn metric<'a>(body: &'a Value, key: &str) -> Option<&'a Value> {
    body["trends"]["metrics"].as_array()?.iter().find(|m| m["key"] == key)
}

#[tokio::test]
async fn progress_matches_the_contract() {
    let env = env(UNREACHABLE).await;
    let uid = user(&env.pool).await;
    let token = sign_in(&env.pool, uid).await;

    let (status, body) = call(&env.app, "GET", "/v1/progress", Some(&token), None).await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(body["analysed_games"], 0);
    assert!(body["trends"].is_null(), "fewer than 6 analysed games gives no trends");
    assert_eq!(body["streak"]["target_days"], 3);
    assert_eq!(body["xp"]["total"], 0);
    assert_eq!(body["last_active_at"], Value::Null);

    // Six analysed losses: the three newest hang a piece, all of them blunder in 4 s.
    for hours_ago in 0..6 {
        analysed_loss(&env.pool, uid, hours_ago, hours_ago < 3).await;
    }
    // One own puzzle never tried, one solved and one missed attempt.
    sqlx::query(
        "insert into puzzles (id, source, fen, moves, has_setup, rating, themes, user_id, game_id) \
         values ('own-1', 'own', 'fen', '{}'::text[], false, 1200, '{}'::text[], $1, \
         (select id from games where user_id = $1 order by end_time desc limit 1))",
    )
    .bind(uid)
    .execute(&env.pool)
    .await
    .expect("insert own puzzle");
    for (puzzle, solved) in [("lichess-a", true), ("lichess-b", false)] {
        sqlx::query(
            "insert into puzzle_attempts (user_id, puzzle_id, solved, ms, rating_before, rating_after) \
             values ($1, $2, $3, 1000, 1000, 1010)",
        )
        .bind(uid)
        .bind(puzzle)
        .bind(solved)
        .execute(&env.pool)
        .await
        .expect("insert attempt");
    }

    let (status, body) = call(&env.app, "GET", "/v1/progress", Some(&token), None).await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(body["analysed_games"], 6);
    assert_eq!(body["trends"]["window"], 3, "N = min(10, floor(6 / 2))");
    assert_eq!(metric(&body, "blunders_per_game").unwrap()["recent"], 1.0);
    assert_eq!(metric(&body, "blunders_per_game").unwrap()["better"], "lower");
    assert_eq!(metric(&body, "hung_pieces_per_game").unwrap()["recent"], 1.0);
    assert_eq!(metric(&body, "hung_pieces_per_game").unwrap()["previous"], 0.0);
    assert_eq!(metric(&body, "avg_seconds_per_move").unwrap()["recent"], 4.0);
    assert_eq!(metric(&body, "avg_seconds_per_move").unwrap()["better"], "higher");
    assert!(metric(&body, "conversion_rate").is_none(), "no chance games, so no conversion metric");

    assert_eq!(body["streak"]["active_today"], true);
    assert_eq!(body["xp"]["total"], 13, "one solved (10) and one missed (3)");
    assert_eq!(body["xp"]["level"], 1);
    assert_eq!(body["since_start"]["puzzles_solved"], 1);
    assert_eq!(body["since_start"]["games_analysed"], 6);
    assert_eq!(body["mistakes_due"], 1, "the own puzzle was never tried");
    assert!(body["last_active_at"].is_string());
}

/// An own puzzle on the mate in `game`, at ply 4.
async fn own_puzzle_in_game(pool: &PgPool, user: Uuid, game: Uuid, id: &str) {
    sqlx::query(
        "insert into puzzles (id, source, fen, moves, has_setup, rating, themes, user_id, game_id, ply) \
         values ($1, 'own', $2, array['d1d8'], false, 1200, array['mate'], $3, $4, 4)",
    )
    .bind(id)
    .bind(seed::MATE_FEN)
    .bind(user)
    .bind(game)
    .execute(pool)
    .await
    .expect("insert own puzzle");
}

/// Mistakes due is the count of the own puzzles `/puzzles/next` serves: newest 100 games, SRS-due or never
/// tried. A puzzle from a game outside the window never counts.
#[tokio::test]
async fn mistakes_due_equals_the_own_puzzles_served_from_the_window() {
    let env = env(UNREACHABLE).await;
    let uid = seed::user(&env.pool, 7101, Some(900)).await;
    let token = seed::sign_in(&env.pool, uid, "mistakes-due-token").await;
    let old = seed::game(&env.pool, uid, "white", "loss", "checkmated", &["e2e4", "e7e5"], 500).await;
    let newest = seed::game(&env.pool, uid, "white", "loss", "checkmated", &["e2e4", "e7e5"], 1).await;
    for hours in 2..=100 {
        seed::game(&env.pool, uid, "white", "loss", "checkmated", &["e2e4", "e7e5"], hours).await;
    }
    for (id, game) in [("p-new", newest), ("p-due", newest), ("p-later", newest), ("p-old", old), ("p-old-due", old)] {
        own_puzzle_in_game(&env.pool, uid, game, id).await;
    }
    for id in ["p-due", "p-later"] {
        sqlx::query("insert into puzzle_attempts (user_id, puzzle_id, solved, ms, rating_before, rating_after) values ($1, $2, false, 1000, 900, 890)")
            .bind(uid)
            .bind(id)
            .execute(&env.pool)
            .await
            .expect("insert attempt");
    }
    sqlx::query("insert into srs_items (user_id, kind, item_id, due_at) values ($1, 'puzzle', 'p-due', now() - interval '1 hour'), ($1, 'puzzle', 'p-later', now() + interval '3 days'), ($1, 'puzzle', 'p-old-due', now() - interval '1 hour')")
        .bind(uid)
        .execute(&env.pool)
        .await
        .expect("insert srs items");

    let (status, body) = call(&env.app, "GET", "/v1/progress", Some(&token), None).await;
    assert_eq!(status, StatusCode::OK, "{body}");
    assert_eq!(body["mistakes_due"], 2, "p-new (never tried) and p-due (due); not p-later or the old game");

    let (status, served) = call(&env.app, "GET", "/v1/puzzles/next?n=50&source=own", Some(&token), None).await;
    assert_eq!(status, StatusCode::OK, "{served}");
    let mut ids: Vec<String> = served["items"].as_array().unwrap().iter().map(|i| i["id"].as_str().unwrap().to_string()).collect();
    ids.sort();
    assert_eq!(ids, ["p-due", "p-new"], "{served}");
}

/// A reviewed game and a drill answer each count as a training day for the streak.
#[tokio::test]
async fn a_review_and_a_drill_answer_count_as_active_days() {
    let env = env(UNREACHABLE).await;
    let reviewer = seed::user(&env.pool, 7102, Some(900)).await;
    let driller = seed::user(&env.pool, 7103, Some(900)).await;
    let reviewer_token = seed::sign_in(&env.pool, reviewer, "review-day-token").await;
    let drill_token = seed::sign_in(&env.pool, driller, "drill-day-token").await;
    let game = seed::game(&env.pool, reviewer, "white", "loss", "checkmated", &["e2e4", "e7e5"], 1).await;
    sqlx::query("update games set reviewed_at = now() where id = $1")
        .bind(game)
        .execute(&env.pool)
        .await
        .expect("mark reviewed");
    sqlx::query("insert into srs_items (user_id, kind, item_id, due_at, answered_at) values ($1, 'drill', 'g:4', now() + interval '1 day', now())")
        .bind(driller)
        .execute(&env.pool)
        .await
        .expect("insert drill answer");

    let (status, body) = call(&env.app, "GET", "/v1/progress", Some(&reviewer_token), None).await;
    assert_eq!(status, StatusCode::OK, "{body}");
    assert_eq!(body["streak"]["active_today"], true, "a review today is training: {body}");
    assert_eq!(body["streak"]["days_this_week"], 1);
    assert!(body["last_active_at"].is_string());

    let (_, body) = call(&env.app, "GET", "/v1/progress", Some(&drill_token), None).await;
    assert_eq!(body["streak"]["active_today"], true, "a drill answer today is training: {body}");
    assert_eq!(body["streak"]["days_this_week"], 1);
}
