//! `GET /v1/analysis/queue`: the games the browser should analyse next. Deep games (the latest 100)
//! come first, newest first, then the older background games.
use anyhow::Result;
use serde::Serialize;
use sqlx::PgPool;
use uuid::Uuid;

use super::{pending::{PENDING, WINDOW}, san::START_FEN};

/// Engine nodes per position for each kind (spec 09). The browser scales these by its node scale.
pub const DEEP_NODES: u32 = 150_000;
pub const BACKGROUND_NODES: u32 = 60_000;

#[derive(Debug, Serialize, sqlx::FromRow)]
pub struct QueueItem {
    pub game_id: Uuid,
    pub start_fen: &'static str,
    pub moves_uci: Vec<String>,
    pub ply_count: i32,
    pub kind: &'static str,
    pub nodes: u32,
}

#[derive(Debug, Serialize)]
pub struct Queue {
    pub items: Vec<QueueItem>,
    pub deep_remaining: i64,
    pub background_remaining: i64,
}

#[derive(sqlx::FromRow)]
struct Row {
    game_id: Uuid,
    moves_uci: Vec<String>,
    ply_count: i32,
    background: bool,
}

/// The next `n` games still to analyse, and how many deep and background games are left.
pub async fn next(db: &PgPool, user_id: Uuid, n: i64) -> Result<Queue> {
    let rows = sqlx::query_as::<_, Row>(&format!(
        "with ranked as (select id, moves_uci, ply_count, analysis_status, \
           row_number() over (order by end_time desc, id) as rn from games where user_id = $1 and rules = 'chess') \
         select id as game_id, moves_uci, ply_count, rn > $2 as background from ranked \
         where {PENDING} order by rn limit $3"
    ))
    .bind(user_id)
    .bind(WINDOW)
    .bind(n)
    .fetch_all(db)
    .await?;
    let (deep_remaining, background_remaining): (i64, i64) = sqlx::query_as(&format!(
        "with ranked as (select analysis_status, row_number() over (order by end_time desc, id) as rn \
           from games where user_id = $1 and rules = 'chess') \
         select count(*) filter (where rn <= $2 and {PENDING}), count(*) filter (where rn > $2 and {PENDING}) \
         from ranked"
    ))
    .bind(user_id)
    .bind(WINDOW)
    .fetch_one(db)
    .await?;
    let items = rows
        .into_iter()
        .map(|r| {
            let (kind, nodes) = if r.background {
                ("background", BACKGROUND_NODES)
            } else {
                ("deep", DEEP_NODES)
            };
            QueueItem {
                game_id: r.game_id,
                start_fen: START_FEN,
                moves_uci: r.moves_uci,
                ply_count: r.ply_count,
                kind,
                nodes,
            }
        })
        .collect();
    Ok(Queue {
        items,
        deep_remaining,
        background_remaining,
    })
}
