//! `GET /v1/analysis/queue`: the games the browser should analyse next, newest first. Only the latest
//! `WINDOW` chess games are offered; older games are never analysed (spec 02).
use anyhow::Result;
use chrono::{DateTime, Utc};
use serde::Serialize;
use sqlx::PgPool;
use uuid::Uuid;

use super::{pending::{PENDING, WINDOW}, san::START_FEN};

/// Engine nodes per position (spec 09). The browser scales these by its node scale.
pub const DEEP_NODES: u32 = 150_000;

#[derive(Debug, Serialize, sqlx::FromRow)]
pub struct QueueItem {
    pub game_id: Uuid,
    pub start_fen: &'static str,
    pub moves_uci: Vec<String>,
    pub ply_count: i32,
    pub nodes: u32,
    pub opp_username: String,
    pub end_time: DateTime<Utc>,
}

#[derive(Debug, Serialize)]
pub struct Queue {
    pub items: Vec<QueueItem>,
    pub deep_remaining: i64,
}

#[derive(sqlx::FromRow)]
struct Row {
    game_id: Uuid,
    moves_uci: Vec<String>,
    ply_count: i32,
    opp_username: String,
    end_time: DateTime<Utc>,
}

/// The next `n` games still to analyse, and how many are left.
pub async fn next(db: &PgPool, user_id: Uuid, n: i64) -> Result<Queue> {
    let rows = sqlx::query_as::<_, Row>(&format!(
        "with ranked as (select id, moves_uci, ply_count, opp_username, end_time, analysis_status, \
           row_number() over (order by end_time desc, id) as rn from games where user_id = $1 and rules = 'chess') \
         select id as game_id, moves_uci, ply_count, opp_username, end_time from ranked \
         where rn <= $2 and {PENDING} and moves_uci is not null order by rn limit $3"
    ))
    .bind(user_id)
    .bind(WINDOW)
    .bind(n)
    .fetch_all(db)
    .await?;
    let deep_remaining: i64 = sqlx::query_scalar(&format!(
        "with ranked as (select analysis_status, row_number() over (order by end_time desc, id) as rn \
           from games where user_id = $1 and rules = 'chess') \
         select count(*) from ranked where rn <= $2 and {PENDING}"
    ))
    .bind(user_id)
    .bind(WINDOW)
    .fetch_one(db)
    .await?;
    let items = rows
        .into_iter()
        .map(|r| QueueItem {
            game_id: r.game_id,
            start_fen: START_FEN,
            moves_uci: r.moves_uci,
            ply_count: r.ply_count,
            nodes: DEEP_NODES,
            opp_username: r.opp_username,
            end_time: r.end_time,
        })
        .collect();
    Ok(Queue { items, deep_remaining })
}
