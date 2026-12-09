//! The user's own openings (spec 14 §3): their newest 100 chess games grouped by opening and colour, and the
//! moves they got wrong before ply 30 in those games, grouped by position and move.
use serde::Serialize;
use sqlx::PgPool;
use uuid::Uuid;

use crate::error::AppError;

/// The games both lists read: the user's newest `rules = 'chess'` games.
const WINDOW: i64 = 100;
const MAX_OPENINGS: i64 = 10;
const MAX_MISTAKES: i64 = 20;

/// One row of `openings`. `win`, `loss` and `draw` come from `games.result`, as the stats module reads them.
#[derive(Debug, Serialize, sqlx::FromRow)]
pub struct Opening {
    pub name: String,
    pub color: String,
    pub games: i64,
    pub win: i64,
    pub loss: i64,
    pub draw: i64,
}

/// One row of `mistakes`: the newest game that repeated the move, and how many games did.
#[derive(Debug, Serialize, sqlx::FromRow)]
pub struct Mistake {
    pub id: String,
    pub game_id: Uuid,
    pub ply: i32,
    pub fen: String,
    pub color: String,
    pub opening: Option<String>,
    pub played_san: String,
    pub best_san: String,
    pub best_uci: String,
    pub label: String,
    pub count: i64,
}

/// The newest games' openings by colour, most games first. Games with no opening name are left out.
pub async fn openings(db: &PgPool, user_id: Uuid) -> Result<Vec<Opening>, AppError> {
    let rows = sqlx::query_as::<_, Opening>(
        "with recent as (select opening, color, result from games \
           where user_id = $1 and rules = 'chess' order by end_time desc, id desc limit $2) \
         select opening as name, color, count(*) as games, \
           count(*) filter (where result = 'win') as win, \
           count(*) filter (where result = 'loss') as loss, \
           count(*) filter (where result = 'draw') as draw \
         from recent where opening is not null \
         group by opening, color order by games desc, opening, color limit $3",
    )
    .bind(user_id)
    .bind(WINDOW)
    .bind(MAX_OPENINGS)
    .fetch_all(db)
    .await?;
    Ok(rows)
}

/// Mistake and blunder moves before ply 30 (the opening cutoff, as `opening_error`) in the newest games. Positions are keyed without their move
/// counters. Each key shows its newest game, with the count of distinct games that repeated it.
pub async fn mistakes(db: &PgPool, user_id: Uuid) -> Result<Vec<Mistake>, AppError> {
    let rows = sqlx::query_as::<_, Mistake>(
        "with recent as (select id, opening, color, end_time from games \
           where user_id = $1 and rules = 'chess' order by end_time desc, id desc limit $2), \
         early as (select r.id as game_id, r.opening, r.color, r.end_time, m.ply, m.fen_before, m.played_uci, \
           m.played_san, m.best_uci, m.best_san, m.label, \
           regexp_replace(m.fen_before, ' [0-9]+ [0-9]+$', '') as key_fen \
           from recent r join move_analysis m on m.game_id = r.id \
           where m.ply < 30 and m.label in ('mistake', 'blunder')), \
         counts as (select key_fen, played_uci, count(distinct game_id) as count from early \
           group by key_fen, played_uci), \
         newest as (select distinct on (key_fen, played_uci) * from early \
           order by key_fen, played_uci, end_time desc, game_id, ply) \
         select n.game_id::text || '-' || n.ply::text as id, n.game_id, n.ply, n.fen_before as fen, n.color, \
           n.opening, n.played_san, n.best_san, n.best_uci, n.label, c.count \
         from newest n join counts c using (key_fen, played_uci) \
         order by c.count desc, n.end_time desc, n.game_id, n.ply limit $3",
    )
    .bind(user_id)
    .bind(WINDOW)
    .bind(MAX_MISTAKES)
    .fetch_all(db)
    .await?;
    Ok(rows)
}
