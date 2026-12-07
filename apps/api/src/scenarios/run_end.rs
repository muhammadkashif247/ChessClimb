//! Ending a scenario run (spec 05): the final score, the pass rule, the debrief and the stored result.
//! `play` calls `evaluate_final` before it claims the run, then `finish` once the game is over or the
//! user has used up their moves.
use shakmaty::{Chess, Position};

use super::{
    rules::{self, FINAL_DEPTH},
    run_load::{user_color, RunRow},
};
use crate::{
    analysis::{evals, san::{from_fen, parse_move, san_of}},
    coach::debrief::{self, Debrief, DebriefFacts},
    engine::{Eval, Lease},
    error::AppError,
    state::AppState,
};

/// What a finished run ended with. Scores are from the user's view.
pub struct Verdict {
    pub status: &'static str,
    pub final_cp: i32,
    pub debrief: Debrief,
}

/// The engine's score of the final position at `FINAL_DEPTH`. Runs on the caller's lease before the run
/// is claimed, so a busy engine leaves the run untouched.
pub async fn evaluate_final(state: &AppState, lease: &mut Lease, pos: &Chess) -> Result<Eval, AppError> {
    Ok(evals::evaluate(&state.db, lease, std::slice::from_ref(pos), FINAL_DEPTH)
        .await?
        .remove(0))
}

/// Applies the objective's pass rule to the scored final position, writes a debrief and stores the
/// status, score and debrief. `moves` is the full move list, user moves at even indices.
pub async fn finish(state: &AppState, run: &RunRow, moves: &[String], pos: &Chess, eval: Eval) -> Result<Verdict, AppError> {
    let user = user_color(&run.fen);
    let to_move_is_user = pos.turn() == user;
    let score = rules::user_score(eval.cp, eval.mate, to_move_is_user);
    let user_mate = eval.mate.map(|m| if to_move_is_user { m } else { -m });
    let drawn = pos.is_stalemate() || pos.is_insufficient_material();
    let status = if rules::passes(&run.objective, score, drawn) { "passed" } else { "failed" };

    let (user_moves_san, engine_moves_san) = split_sans(&run.fen, moves)?;
    let debrief = debrief::scenario_debrief(
        state,
        DebriefFacts {
            user_id: run.user_id,
            theme: run.theme.clone(),
            objective: run.objective.clone(),
            start_cp: run.start_cp,
            final_cp: Some(score),
            final_mate: user_mate,
            user_moves_san,
            engine_moves_san,
            result: status.into(),
        },
    )
    .await;
    sqlx::query("update scenario_runs set status = $2, final_cp = $3, debrief = $4 where id = $1")
        .bind(run.id)
        .bind(status)
        .bind(score)
        .bind(sqlx::types::Json(&debrief))
        .execute(&state.db)
        .await?;
    Ok(Verdict {
        status,
        final_cp: score,
        debrief,
    })
}

/// The SAN of the user's moves and of the engine's moves. The user is to move at the start.
fn split_sans(fen: &str, moves: &[String]) -> Result<(Vec<String>, Vec<String>), AppError> {
    let mut pos = from_fen(fen)?;
    let (mut user, mut engine) = (Vec::new(), Vec::new());
    for (i, uci) in moves.iter().enumerate() {
        let san = san_of(&pos, uci)?;
        if i % 2 == 0 {
            user.push(san);
        } else {
            engine.push(san);
        }
        let mv = parse_move(&pos, uci)?;
        pos.play_unchecked(mv);
    }
    Ok((user, engine))
}
