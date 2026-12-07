//! Engine checks on a lesson draft (spec 03): each FEN must parse, and each quiz move must be legal
//! and within 5 win% of the engine's best move (depth 12). Failing FENs are dropped; failing quiz items are dropped.
use anyhow::Result;
use shakmaty::Position;

use super::draft::{LessonDraft, QuizItem};
use crate::{
    analysis::{
        evals::evaluate,
        san::{from_fen, parse_move},
        win::win_percent,
    },
    engine::Lease,
    state::AppState,
};

const DEPTH: u32 = 12;
const MAX_LOSS_WIN_PERCENT: f64 = 5.0;

pub async fn check(state: &AppState, mut draft: LessonDraft) -> Result<LessonDraft> {
    for section in &mut draft.sections {
        if section.fen.as_deref().is_some_and(|fen| from_fen(fen).is_err()) {
            section.fen = None;
        }
    }
    let mut lease = state.engine_pool.lease().await?;
    let mut kept = Vec::new();
    for item in draft.quiz.drain(..) {
        if item_is_sound(state, &mut lease, &item).await? {
            kept.push(item);
        }
    }
    draft.quiz = kept;
    Ok(draft)
}

async fn item_is_sound(state: &AppState, lease: &mut Lease, item: &QuizItem) -> Result<bool> {
    let Ok(pos) = from_fen(&item.fen) else {
        return Ok(false);
    };
    let Some(first) = item.solution_uci.first() else {
        return Ok(false);
    };
    let Ok(mv) = parse_move(&pos, first) else {
        return Ok(false);
    };
    let mut after = pos.clone();
    after.play_unchecked(mv);
    let evals = evaluate(&state.db, lease, &[pos.clone(), after.clone()], DEPTH).await?;
    // Win chance for the side to move: the best line from `pos`, and the played move seen from `after`.
    let best = win_percent(&evals[0]);
    let played = 100.0 - win_percent(&evals[1]);
    Ok(best - played <= MAX_LOSS_WIN_PERCENT)
}
