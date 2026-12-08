//! Scenario runs (spec 05): a run starts at a key moment. The browser plays the engine's replies and
//! posts the finished line to `run_end::finish`, which is where the run ends.
use serde::Serialize;
use shakmaty::Color;
use sqlx::PgPool;
use uuid::Uuid;

use super::{
    rules::{self, MOVES_LIMIT},
    run_load::{self, user_color},
};
use crate::{error::AppError, goals::ladder, state::AppState};

/// Contract response of `POST /scenarios/{id}/runs`.
#[derive(Debug, Serialize)]
pub struct Started {
    pub run_id: Uuid,
    pub fen: String,
    pub orientation: &'static str,
    pub objective: String,
    pub moves_left: i32,
    pub engine_skill: u8,
    pub start_cp: Option<i32>,
}

/// Starts a run of the user's scenario. The user's active run for it is reused when one exists; otherwise
/// a new run starts at the engine strength the ladder target gives.
pub async fn start(state: &AppState, user_id: Uuid, scenario_id: Uuid) -> Result<Started, AppError> {
    let db = &state.db;
    let (fen, objective, start_cp): (String, String, Option<i32>) =
        sqlx::query_as("select fen, objective, start_cp from scenarios where id = $1 and user_id = $2")
            .bind(scenario_id)
            .bind(user_id)
            .fetch_optional(db)
            .await?
            .ok_or_else(run_load::not_found)?;
    let active: Option<(Uuid, i32)> = sqlx::query_as(
        "select id, engine_skill from scenario_runs where scenario_id = $1 and user_id = $2 and status = 'active' \
         order by created_at desc limit 1",
    )
    .bind(scenario_id)
    .bind(user_id)
    .fetch_optional(db)
    .await?;
    let (run_id, engine_skill) = match active {
        Some((run_id, skill)) => (run_id, u8::try_from(skill).unwrap_or(0)),
        None => {
            let skill = rules::engine_skill(ladder_target(db, user_id).await?);
            let run_id: Uuid = sqlx::query_scalar(
                "insert into scenario_runs (scenario_id, user_id, fen, engine_skill) values ($1, $2, $3, $4) returning id",
            )
            .bind(scenario_id)
            .bind(user_id)
            .bind(&fen)
            .bind(i32::from(skill))
            .fetch_one(db)
            .await?;
            (run_id, skill)
        }
    };
    let orientation = if user_color(&fen) == Color::White { "white" } else { "black" };
    Ok(Started {
        run_id,
        fen,
        orientation,
        objective,
        moves_left: MOVES_LIMIT,
        engine_skill,
        start_cp,
    })
}

/// The ladder's target rung, else the rung above the user's game rating, else 500.
async fn ladder_target(db: &PgPool, user_id: Uuid) -> Result<i32, AppError> {
    let target: Option<i32> = sqlx::query_scalar("select target_rating from ladder where user_id = $1")
        .bind(user_id)
        .fetch_optional(db)
        .await?;
    if let Some(target) = target {
        return Ok(target);
    }
    let rating: Option<i32> = sqlx::query_scalar("select game_rating from users where id = $1")
        .bind(user_id)
        .fetch_one(db)
        .await?;
    Ok(rating.map_or(500, ladder::target))
}
