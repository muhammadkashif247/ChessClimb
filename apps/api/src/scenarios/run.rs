//! Scenario runs (spec 05): start at a key moment, play up to 12 user moves against Stockfish, then score
//! the final position. `finish` is the one place a run ends.
use axum::http::StatusCode;
use serde::Serialize;
use serde_json::Value;
use shakmaty::{CastlingMode, Chess, Color, Position};
use sqlx::PgPool;
use uuid::Uuid;

use super::rules::{self, ENGINE_MOVETIME_MS, FINAL_DEPTH, MOVES_LIMIT};
use crate::{
    analysis::{evals, san::{fen_of, from_fen, parse_move, san_of}},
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
    pub debrief: Option<Value>,
}

/// What a finished run ended with.
pub struct Verdict {
    pub status: &'static str,
    pub final_cp: i32,
}

#[derive(sqlx::FromRow)]
struct RunRow {
    fen: String,
    moves_uci: Vec<String>,
    status: String,
    objective: String,
    engine_skill: i32,
}

const RUN_SQL: &str = "select r.fen, r.moves_uci, r.status, s.objective, r.engine_skill from scenario_runs r \
    join scenarios s on s.id = r.scenario_id where r.id = $1 and r.user_id = $2";

fn not_found() -> AppError {
    AppError::api(StatusCode::NOT_FOUND, "not_found", "Not found.")
}

fn illegal() -> AppError {
    AppError::api(StatusCode::BAD_REQUEST, "illegal_move", "That move is not legal here.")
}

/// The user plays the side to move in the stored fen.
fn user_color(fen: &str) -> Color {
    if fen.split_whitespace().nth(1) == Some("b") {
        Color::Black
    } else {
        Color::White
    }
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
            .ok_or_else(not_found)?;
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

/// The run's position: the stored fen with the moves played so far.
fn position(fen: &str, moves: &[String]) -> Result<Chess, AppError> {
    let mut pos = from_fen(fen)?;
    for uci in moves {
        let mv = parse_move(&pos, uci)?;
        pos.play_unchecked(mv);
    }
    Ok(pos)
}

/// Plays the user's move, then the engine's reply unless the game is over or the user has used up
/// their moves. Ends the run when it is over.
pub async fn play(state: &AppState, user_id: Uuid, run_id: Uuid, uci: &str) -> Result<Turn, AppError> {
    let db = &state.db;
    let run: RunRow = sqlx::query_as(RUN_SQL)
        .bind(run_id)
        .bind(user_id)
        .fetch_optional(db)
        .await?
        .ok_or_else(not_found)?;
    if run.status != "active" {
        return Err(AppError::api(StatusCode::CONFLICT, "run_over", "This run has already ended."));
    }
    let user = user_color(&run.fen);
    let mut pos = position(&run.fen, &run.moves_uci)?;
    let mv = parse_move(&pos, uci).map_err(|_| illegal())?;
    // The user is to move at every stored position, so the completed pairs give the user's count.
    let user_moves = run.moves_uci.len() as i32 / 2 + 1;
    let mut moves = run.moves_uci.clone();
    moves.push(mv.to_uci(CastlingMode::Standard).to_string());
    pos.play_unchecked(mv);

    let mut reply = None;
    if !pos.is_game_over() && user_moves < MOVES_LIMIT {
        let skill = u8::try_from(run.engine_skill).unwrap_or(0);
        let mut lease = state.engine_pool.lease().await?;
        let best = lease.uci().play(&fen_of(&pos), skill, ENGINE_MOVETIME_MS).await?;
        let engine_san = san_of(&pos, &best)?;
        pos.play_unchecked(parse_move(&pos, &best)?);
        moves.push(best.clone());
        reply = Some((best, engine_san));
    }
    sqlx::query("update scenario_runs set moves_uci = $2 where id = $1")
        .bind(run_id)
        .bind(&moves)
        .execute(db)
        .await?;

    let ended = pos.is_game_over() || user_moves >= MOVES_LIMIT;
    let verdict = if ended {
        Some(finish(state, run_id, &run.objective, &pos, user).await?)
    } else {
        None
    };
    Ok(Turn {
        fen: fen_of(&pos),
        engine_uci: reply.as_ref().map(|(uci, _)| uci.clone()),
        engine_san: reply.map(|(_, san)| san),
        moves_left: (MOVES_LIMIT - user_moves).max(0),
        status: verdict.as_ref().map_or("active", |v| v.status),
        final_cp: verdict.map(|v| v.final_cp),
        debrief: None,
    })
}

/// Ends a run: scores the final position at `FINAL_DEPTH` from the user's view, applies the objective's
/// pass rule, and stores the status and score.
pub async fn finish(
    state: &AppState,
    run_id: Uuid,
    objective: &str,
    pos: &Chess,
    user: Color,
) -> Result<Verdict, AppError> {
    let mut lease = state.engine_pool.lease().await?;
    let evals = evals::evaluate(&state.db, &mut lease, std::slice::from_ref(pos), FINAL_DEPTH).await?;
    let eval = &evals[0];
    let score = rules::user_score(eval.cp, eval.mate, pos.turn() == user);
    let drawn = pos.is_stalemate() || pos.is_insufficient_material();
    let status = if rules::passes(objective, score, drawn) { "passed" } else { "failed" };
    sqlx::query("update scenario_runs set status = $2, final_cp = $3 where id = $1")
        .bind(run_id)
        .bind(status)
        .bind(score)
        .execute(&state.db)
        .await?;
    Ok(Verdict {
        status,
        final_cp: score,
    })
}
