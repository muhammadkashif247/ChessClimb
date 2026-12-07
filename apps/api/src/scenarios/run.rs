//! Scenario runs (spec 05): start at a key moment, then play up to 12 user moves against Stockfish.
//! `play` ends a run through `run_end::finish`, the one place a run ends.
use axum::http::StatusCode;
use serde::Serialize;
use shakmaty::{CastlingMode, Color, Position};
use sqlx::PgPool;
use uuid::Uuid;

use super::{
    rules::{self, ENGINE_MOVETIME_MS, MOVES_LIMIT},
    run_end,
    run_load::{self, user_color},
};
use crate::{
    analysis::san::{fen_of, parse_move, san_of},
    coach::debrief::Debrief,
    error::AppError,
    goals::ladder,
    state::AppState,
};

/// Contract response of `POST /scenarios/{id}/runs`.
#[derive(Debug, Serialize)]
pub struct Started {
    pub run_id: Uuid,
    pub fen: String,
    pub orientation: &'static str,
    pub objective: String,
    pub moves_left: i32,
    pub engine_skill: u8,
}

/// Contract response of `POST /scenario-runs/{id}/move`.
#[derive(Debug, Serialize)]
pub struct Turn {
    pub fen: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub engine_uci: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub engine_san: Option<String>,
    pub moves_left: i32,
    pub status: &'static str,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub final_cp: Option<i32>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub debrief: Option<Debrief>,
}

/// Starts a run of the user's scenario. The engine strength follows the ladder target.
pub async fn start(state: &AppState, user_id: Uuid, scenario_id: Uuid) -> Result<Started, AppError> {
    let db = &state.db;
    let (fen, objective): (String, String) =
        sqlx::query_as("select fen, objective from scenarios where id = $1 and user_id = $2")
            .bind(scenario_id)
            .bind(user_id)
            .fetch_optional(db)
            .await?
            .ok_or_else(run_load::not_found)?;
    let engine_skill = rules::engine_skill(ladder_target(db, user_id).await?);
    let run_id: Uuid = sqlx::query_scalar(
        "insert into scenario_runs (scenario_id, user_id, fen, engine_skill) values ($1, $2, $3, $4) returning id",
    )
    .bind(scenario_id)
    .bind(user_id)
    .bind(&fen)
    .bind(i32::from(engine_skill))
    .fetch_one(db)
    .await?;
    let orientation = if user_color(&fen) == Color::White { "white" } else { "black" };
    Ok(Started {
        run_id,
        fen,
        orientation,
        objective,
        moves_left: MOVES_LIMIT,
        engine_skill,
    })
}

/// Stores the moves after one turn, but only if the run is still active and holds `expected` moves.
/// Returns false when another turn got there first. Only the winning turn may end the run.
pub async fn claim(db: &PgPool, run_id: Uuid, expected: usize, moves: &[String]) -> Result<bool, AppError> {
    let rows = sqlx::query(
        "update scenario_runs set moves_uci = $2 where id = $1 and status = 'active' and cardinality(moves_uci) = $3",
    )
    .bind(run_id)
    .bind(moves)
    .bind(expected as i32)
    .execute(db)
    .await?
    .rows_affected();
    Ok(rows == 1)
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

/// Plays the user's move, then the engine's reply unless the game is over or the user has used up
/// their moves. Ends the run when it is over.
pub async fn play(state: &AppState, user_id: Uuid, run_id: Uuid, uci: &str) -> Result<Turn, AppError> {
    let db = &state.db;
    let run = run_load::load(db, user_id, run_id).await?;
    if run.status != "active" {
        return Err(AppError::api(StatusCode::CONFLICT, "run_over", "This run has already ended."));
    }
    let mut pos = run_load::position(&run.fen, &run.moves_uci)?;
    let mv = parse_move(&pos, uci).map_err(|_| run_load::illegal())?;
    // The user is to move at every stored position, so the completed pairs give the user's count.
    let user_moves = run.moves_uci.len() as i32 / 2 + 1;
    let mut moves = run.moves_uci.clone();
    moves.push(mv.to_uci(CastlingMode::Standard).to_string());
    pos.play_unchecked(mv);

    // The engine is leased before the claim, so a busy engine answers 503 with the run unchanged.
    let mut lease = state.engine_pool.lease_interactive().await?;
    let mut reply = None;
    if !pos.is_game_over() && user_moves < MOVES_LIMIT {
        let skill = u8::try_from(run.engine_skill).unwrap_or(0);
        let best = lease.uci().play(&fen_of(&pos), skill, ENGINE_MOVETIME_MS).await?;
        let engine_san = san_of(&pos, &best)?;
        pos.play_unchecked(parse_move(&pos, &best)?);
        moves.push(best.clone());
        reply = Some((best, engine_san));
    }
    let ended = pos.is_game_over() || user_moves >= MOVES_LIMIT;
    let final_eval = if ended {
        Some(run_end::evaluate_final(state, &mut lease, &pos).await?)
    } else {
        None
    };
    drop(lease);
    if !claim(db, run_id, run.moves_uci.len(), &moves).await? {
        return Err(AppError::api(StatusCode::CONFLICT, "stale_run", "The run changed. Reload and try again."));
    }

    let verdict = match final_eval {
        Some(eval) => Some(run_end::finish(state, &run, &moves, &pos, eval).await?),
        None => None,
    };
    Ok(Turn {
        fen: fen_of(&pos),
        engine_uci: reply.as_ref().map(|(uci, _)| uci.clone()),
        engine_san: reply.map(|(_, san)| san),
        moves_left: (MOVES_LIMIT - user_moves).max(0),
        status: verdict.as_ref().map_or("active", |v| v.status),
        final_cp: verdict.as_ref().map(|v| v.final_cp),
        debrief: verdict.map(|v| v.debrief),
    })
}
