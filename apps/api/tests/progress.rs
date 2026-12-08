mod common;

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
         my_rating, opp_rating, opp_username, result, my_result_code, opp_result_code, pgn, moves_uci, \
         my_times, ply_count, analysis_status) \
         values ($1, $2, 'https://www.chess.com/game/live/x', 'rapid', '600+5', 'chess', true, \
         now() - ($3::int * interval '1 hour'), 'white', 800, 800, 'bob', 'loss', 'checkmated', 'win', \
         '1. e4', '{}'::text[], '{}'::real[], 40, 'done') returning id",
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
        "insert into puzzles (id, source, fen, moves, has_setup, rating, themes, user_id) \
         values ('own-1', 'own', 'fen', '{}'::text[], false, 1200, '{}'::text[], $1)",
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
