//! Seeding helpers for the training integration tests (puzzles, scenarios, openings). Rows are written
//! straight into the tables, so these tests need no chess.com mock. Engine tests call `engine_available`.
#![allow(dead_code)]

use api::auth::codes::hash_token;
use chrono::{Duration, Utc};
use sqlx::PgPool;
use uuid::Uuid;

/// The starting position of the forced mate used throughout: `Rd8#` for white.
pub const MATE_FEN: &str = "6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1";

/// Whether a Stockfish process starts from PATH. Engine tests skip with a message when it does not.
pub async fn engine_available() -> bool {
    api::engine::EnginePool::new("stockfish", 1).lease().await.is_ok()
}

pub async fn user(pool: &PgPool, player_id: i64, game_rating: Option<i32>) -> Uuid {
    sqlx::query_scalar(
        "insert into users (chesscom_player_id, username, game_rating, primary_time_class) \
         values ($1, $2, $3, 'rapid') returning id",
    )
    .bind(player_id)
    .bind(format!("player{player_id}"))
    .bind(game_rating)
    .fetch_one(pool)
    .await
    .expect("insert user")
}

/// Stores a session for `user` and returns its bearer token.
pub async fn sign_in(pool: &PgPool, user: Uuid, token: &str) -> String {
    sqlx::query("insert into sessions (token_hash, user_id, expires_at) values ($1, $2, now() + interval '1 day')")
        .bind(hash_token(token))
        .bind(user)
        .execute(pool)
        .await
        .expect("insert session");
    token.to_string()
}

/// A rated chess game, already analysed, that ended `hours_ago` hours back.
pub async fn game(pool: &PgPool, user: Uuid, color: &str, result: &str, code: &str, moves: &[&str], hours_ago: i64) -> Uuid {
    let moves: Vec<String> = moves.iter().map(|m| m.to_string()).collect();
    sqlx::query_scalar(
        "insert into games (user_id, chesscom_uuid, url, time_class, time_control, rules, rated, end_time, color, \
         my_rating, opp_rating, opp_username, result, my_result_code, opp_result_code, pgn, moves_uci, ply_count, \
         analysis_status) values ($1, $2, $3, 'rapid', '600', 'chess', true, $4, $5, 1000, 1000, 'opp', $6, $7, \
         'checkmated', '', $8, $9, 'done') returning id",
    )
    .bind(user)
    .bind(Uuid::new_v4().to_string())
    .bind(format!("https://www.chess.com/game/live/{}", Uuid::new_v4()))
    .bind(Utc::now() - Duration::hours(hours_ago))
    .bind(color)
    .bind(result)
    .bind(code)
    .bind(&moves)
    .bind(moves.len() as i32)
    .fetch_one(pool)
    .await
    .expect("insert game")
}

/// One analysed move of the user: its position, the engine's best line and the win chances around it.
pub struct Ply<'a> {
    pub ply: i32,
    pub fen: &'a str,
    pub best: &'a str,
    pub pv: &'a [&'a str],
    pub label: &'a str,
    pub before: f64,
    pub after: f64,
}

pub async fn analysis(pool: &PgPool, game: Uuid, p: Ply<'_>) {
    let pv: Vec<String> = p.pv.iter().map(|s| s.to_string()).collect();
    sqlx::query(
        "insert into move_analysis (game_id, ply, fen_before, played_uci, played_san, best_uci, best_san, pv_san, \
         win_before, win_after, label) values ($1, $2, $3, 'a1a2', 'played', $4, $5, $6, $7, $8, $9)",
    )
    .bind(game)
    .bind(p.ply)
    .bind(p.fen)
    .bind(p.best)
    .bind(&pv[0])
    .bind(&pv)
    .bind(p.before)
    .bind(p.after)
    .bind(p.label)
    .execute(pool)
    .await
    .expect("insert move_analysis");
}

pub async fn tag(pool: &PgPool, game: Uuid, name: &str, ply: i32) {
    sqlx::query("insert into game_tags (game_id, tag, ply) values ($1, $2, $3)")
        .bind(game)
        .bind(name)
        .bind(ply)
        .execute(pool)
        .await
        .expect("insert tag");
}

/// `count` Lichess puzzles `lp-0`, `lp-1`, … at `rating`, all on the hanging-piece theme.
pub async fn lichess_puzzles(pool: &PgPool, count: i32, rating: i32) {
    sqlx::query(
        "insert into puzzles (id, source, fen, moves, has_setup, rating, themes, popularity) \
         select 'lp-' || i, 'lichess', $1, array['d1d8'], true, $2, array['hangingPiece'], 100 \
         from generate_series(0, $3 - 1) as i",
    )
    .bind(MATE_FEN)
    .bind(rating)
    .bind(count)
    .execute(pool)
    .await
    .expect("insert lichess puzzles");
}

/// A hand-made own puzzle with no game attached.
pub async fn own_puzzle(pool: &PgPool, user: Uuid, id: &str, rating: i32) {
    sqlx::query(
        "insert into puzzles (id, source, fen, moves, has_setup, rating, themes, user_id, ply) \
         values ($1, 'own', $2, array['d1d8'], false, $3, array['mate'], $4, 4)",
    )
    .bind(id)
    .bind(MATE_FEN)
    .bind(rating)
    .bind(user)
    .execute(pool)
    .await
    .expect("insert own puzzle");
}
