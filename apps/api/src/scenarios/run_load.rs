//! Loading a scenario run and replaying its position (spec 05).
use axum::http::StatusCode;
use shakmaty::{Chess, Color, Position};
use sqlx::PgPool;
use uuid::Uuid;

use crate::{
    analysis::san::{from_fen, parse_move},
    error::AppError,
};

/// A run with its scenario's theme, objective and start score.
#[derive(sqlx::FromRow)]
pub struct RunRow {
    pub id: Uuid,
    pub user_id: Uuid,
    pub fen: String,
    pub moves_uci: Vec<String>,
    pub status: String,
    pub objective: String,
    pub theme: String,
    pub start_cp: Option<i32>,
    pub engine_skill: i32,
}

const RUN_SQL: &str = "select r.id, r.user_id, r.fen, r.moves_uci, r.status, s.objective, s.theme, s.start_cp, \
    r.engine_skill from scenario_runs r join scenarios s on s.id = r.scenario_id where r.id = $1 and r.user_id = $2";

pub async fn load(db: &PgPool, user_id: Uuid, run_id: Uuid) -> Result<RunRow, AppError> {
    sqlx::query_as(RUN_SQL)
        .bind(run_id)
        .bind(user_id)
        .fetch_optional(db)
        .await?
        .ok_or_else(not_found)
}

pub fn not_found() -> AppError {
    AppError::api(StatusCode::NOT_FOUND, "not_found", "Not found.")
}

pub fn illegal() -> AppError {
    AppError::api(StatusCode::BAD_REQUEST, "illegal_move", "That move is not legal here.")
}

/// The user plays the side to move in the stored fen.
pub fn user_color(fen: &str) -> Color {
    if fen.split_whitespace().nth(1) == Some("b") {
        Color::Black
    } else {
        Color::White
    }
}

/// The run's position: the stored fen with the moves played so far.
pub fn position(fen: &str, moves: &[String]) -> Result<Chess, AppError> {
    let mut pos = from_fen(fen)?;
    for uci in moves {
        let mv = parse_move(&pos, uci)?;
        pos.play_unchecked(mv);
    }
    Ok(pos)
}
