//! Engine facts for a FEN sent with a chat message: best move, eval and line at depth 12.
use axum::http::StatusCode;
use serde_json::json;
use shakmaty::Chess;

use super::format;
use crate::{
    analysis::{
        evals::evaluate,
        san::{from_fen, pv_san, san_of},
    },
    engine::Lease,
    error::AppError,
    state::AppState,
};

const DEPTH: u32 = 12;
const LINE_PLIES: usize = 6;

/// A prompt block with the engine's facts for `fen`, from the side to move. An illegal FEN is a 400.
/// If the engine cannot answer, the chat goes ahead without facts (`None`) and a warning is logged.
pub async fn facts(state: &AppState, fen: &str) -> Result<Option<String>, AppError> {
    let pos = from_fen(fen)
        .map_err(|_| AppError::api(StatusCode::BAD_REQUEST, "invalid_fen", "That FEN is not a legal position."))?;
    // A busy engine skips the facts rather than making the user wait.
    let mut lease = match state.engine_pool.lease_interactive().await {
        Ok(lease) => lease,
        Err(err) => {
            tracing::warn!(error = ?err, "coach chat: engine busy, answering without facts");
            return Ok(None);
        }
    };
    match engine_facts(state, &mut lease, &pos, fen).await {
        Ok(block) => Ok(Some(block)),
        Err(err) => {
            tracing::warn!(error = %err, "coach chat: engine facts unavailable, answering without them");
            Ok(None)
        }
    }
}

async fn engine_facts(state: &AppState, lease: &mut Lease, pos: &Chess, fen: &str) -> anyhow::Result<String> {
    let eval = evaluate(&state.db, lease, std::slice::from_ref(pos), DEPTH)
        .await?
        .remove(0);
    let facts = json!({
        "fen": fen,
        "best_san": san_of(pos, &eval.best_uci)?,
        "eval": format::eval(eval.cp, eval.mate),
        "pv_san": pv_san(pos, &eval.pv_uci, LINE_PLIES),
    });
    Ok(format!("Position facts from the engine (depth {DEPTH}, side to move): {facts}"))
}

