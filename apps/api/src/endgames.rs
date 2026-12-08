//! Endgames from your games (spec 14 §2): the user's endgame mistakes in their newest 100 standard games,
//! where they stood at a win chance of at least 35. Each one becomes a position to replay.
use anyhow::Result;
use chrono::{DateTime, Utc};
use serde::Serialize;
use sqlx::PgPool;
use uuid::Uuid;

use crate::stats::deep::{phase, Phase};

/// Only positions where the user stood at least this well (win chance 0..100) count.
const MIN_WIN_BEFORE: f32 = 35.0;
/// From this win chance up, the goal is to win; below it, to draw.
const WIN_GOAL_AT: f32 = 65.0;
/// Most endgames returned.
const LIMIT: usize = 30;

/// Contract `Endgame`.
#[derive(Debug, Clone, Serialize, PartialEq)]
pub struct Endgame {
    pub id: String,
    pub game_id: Uuid,
    pub ply: i32,
    pub fen: String,
    pub color: String,
    pub goal: &'static str,
    pub played_san: String,
    pub best_san: String,
    pub end_time: DateTime<Utc>,
    pub opp_username: String,
}

/// One candidate row: a user's error move in a recent game.
#[derive(Debug, sqlx::FromRow)]
struct Row {
    game_id: Uuid,
    ply: i32,
    fen_before: String,
    played_san: String,
    best_san: String,
    win_before: f32,
    end_time: DateTime<Utc>,
    color: String,
    opp_username: String,
}

/// The user's endgame mistakes, newest game first. Only the user's newest 100 standard games are looked at.
pub async fn load(db: &PgPool, user_id: Uuid) -> Result<Vec<Endgame>> {
    let rows = sqlx::query_as::<_, Row>(
        "with recent as (select id, end_time, color, opp_username from games \
           where user_id = $1 and rules = 'chess' order by end_time desc, id desc limit 100) \
         select ma.game_id, ma.ply, ma.fen_before, ma.played_san, ma.best_san, ma.win_before, \
           r.end_time, r.color, r.opp_username \
         from move_analysis ma join recent r on r.id = ma.game_id \
         where ma.label in ('mistake', 'blunder') and ma.win_before >= $2 \
         order by r.end_time desc, r.id desc, ma.ply",
    )
    .bind(user_id)
    .bind(MIN_WIN_BEFORE)
    .fetch_all(db)
    .await?;
    Ok(endgames_of(rows))
}

/// Keeps the endgame rows, in order, and caps the list.
fn endgames_of(rows: Vec<Row>) -> Vec<Endgame> {
    rows.into_iter()
        .filter(|r| phase(&r.fen_before, r.ply) == Phase::Endgame)
        .take(LIMIT)
        .map(|r| Endgame {
            id: format!("{}-{}", r.game_id, r.ply),
            game_id: r.game_id,
            ply: r.ply,
            goal: if r.win_before >= WIN_GOAL_AT { "win" } else { "draw" },
            fen: r.fen_before,
            color: r.color,
            played_san: r.played_san,
            best_san: r.best_san,
            end_time: r.end_time,
            opp_username: r.opp_username,
        })
        .collect()
}
