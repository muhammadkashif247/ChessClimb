//! `GET /v1/coach/context`: what the browser coach is told about the player (weak spots, rating, ladder
//! target, this week's goals and the last 5 games).
use anyhow::Result;
use chrono::{DateTime, Utc};
use serde::Serialize;
use serde_json::{json, Value};
use sqlx::PgPool;
use uuid::Uuid;

use crate::{goals::week::week_start, lessons::band::band_for, openings::mine};

/// Worst moves to show: the newest games, and how many.
const WORST_WINDOW: i64 = 20;
const WORST_MOVES: usize = 8;
const OPENING_MISTAKES: usize = 5;

#[derive(Debug, Serialize, sqlx::FromRow)]
pub struct GoalLine {
    pub title: String,
    pub progress: i32,
    pub target: i32,
    pub status: String,
}

/// One of the user's largest win drops among mistakes and blunders (spec 16 §1.5).
#[derive(Debug, Serialize, sqlx::FromRow)]
pub struct WorstMove {
    pub game_id: Uuid,
    pub opp_username: String,
    pub end_time: DateTime<Utc>,
    pub move_no: i32,
    pub played_san: String,
    pub best_san: String,
    pub win_before: f64,
    pub win_after: f64,
    pub tags: Vec<String>,
}

/// One of the user's most repeated opening mistakes.
#[derive(Debug, Serialize)]
pub struct OpeningMistake {
    pub opening: Option<String>,
    pub color: String,
    pub played_san: String,
    pub best_san: String,
    pub count: i64,
}

#[derive(Debug, Serialize, sqlx::FromRow)]
pub struct RecentGame {
    pub result: String,
    pub opening: Option<String>,
    pub tags: Vec<String>,
}

/// Contract `GET /coach/context`. `weakness_top` is the stored `profiles.weakness.top` list as it is.
#[derive(Debug, Serialize)]
pub struct Context {
    pub band: String,
    pub rating: Option<i32>,
    pub target: Option<i32>,
    pub weakness_top: Value,
    pub goals: Vec<GoalLine>,
    pub recent_games: Vec<RecentGame>,
    pub worst_moves: Vec<WorstMove>,
    pub opening_mistakes: Vec<OpeningMistake>,
}

pub async fn load(db: &PgPool, user_id: Uuid) -> Result<Context> {
    let rating: Option<i32> = sqlx::query_scalar("select game_rating from users where id = $1")
        .bind(user_id)
        .fetch_optional(db)
        .await?
        .flatten();
    let weakness: Option<Value> = sqlx::query_scalar("select weakness from profiles where user_id = $1")
        .bind(user_id)
        .fetch_optional(db)
        .await?;
    let weakness_top = weakness.and_then(|w| w.get("top").cloned()).unwrap_or_else(|| json!([]));
    let target: Option<i32> = sqlx::query_scalar("select target_rating from ladder where user_id = $1")
        .bind(user_id)
        .fetch_optional(db)
        .await?;
    let goals = sqlx::query_as::<_, GoalLine>(
        "select title, progress, target, status from goals where user_id = $1 and week_start = $2",
    )
    .bind(user_id)
    .bind(week_start(Utc::now().date_naive()))
    .fetch_all(db)
    .await?;
    let recent_games = sqlx::query_as::<_, RecentGame>(
        "select g.result, g.opening, array(select t.tag from game_tags t where t.game_id = g.id and t.ply >= 0 \
         order by t.tag) as tags from games g where g.user_id = $1 order by g.end_time desc limit 5",
    )
    .bind(user_id)
    .fetch_all(db)
    .await?;
    let worst_moves = worst_moves(db, user_id).await?;
    let opening_mistakes = mine::mistakes(db, user_id)
        .await
        .map_err(|e| anyhow::anyhow!("{e:?}"))?
        .into_iter()
        .take(OPENING_MISTAKES)
        .map(|m| OpeningMistake {
            opening: m.opening,
            color: m.color,
            played_san: m.played_san,
            best_san: m.best_san,
            count: m.count,
        })
        .collect();
    Ok(Context {
        band: band_for(rating),
        rating,
        target,
        weakness_top,
        goals,
        recent_games,
        worst_moves,
        opening_mistakes,
    })
}

/// The largest win drops (`win_before - win_after`) among mistakes and blunders in the newest games.
async fn worst_moves(db: &PgPool, user_id: Uuid) -> Result<Vec<WorstMove>> {
    let rows = sqlx::query_as::<_, WorstMove>(
        "with recent as (select id, opp_username, end_time from games \
           where user_id = $1 and rules = 'chess' order by end_time desc, id desc limit $2) \
         select r.id as game_id, r.opp_username, r.end_time, m.ply / 2 + 1 as move_no, m.played_san, m.best_san, \
           m.win_before::float8 as win_before, m.win_after::float8 as win_after, \
           array(select t.tag from game_tags t where t.game_id = m.game_id and t.ply = m.ply order by t.tag) as tags \
         from recent r join move_analysis m on m.game_id = r.id \
         where m.label in ('mistake', 'blunder') \
         order by (m.win_before - m.win_after) desc, r.end_time desc, m.ply limit $3",
    )
    .bind(user_id)
    .bind(WORST_WINDOW)
    .bind(WORST_MOVES as i64)
    .fetch_all(db)
    .await?;
    Ok(rows)
}
