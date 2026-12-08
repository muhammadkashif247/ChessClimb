//! `GET /v1/coach/context`: what the browser coach is told about the player (weak spots, rating, ladder
//! target, this week's goals and the last 5 games).
use anyhow::Result;
use chrono::Utc;
use serde::Serialize;
use serde_json::{json, Value};
use sqlx::PgPool;
use uuid::Uuid;

use crate::{goals::week::week_start, lessons::band::band_for};

#[derive(Debug, Serialize, sqlx::FromRow)]
pub struct GoalLine {
    pub title: String,
    pub progress: i32,
    pub target: i32,
    pub status: String,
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
    Ok(Context {
        band: band_for(rating),
        rating,
        target,
        weakness_top,
        goals,
        recent_games,
    })
}
