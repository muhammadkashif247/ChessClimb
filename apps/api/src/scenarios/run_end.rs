//! Ending a scenario run (spec 05; `POST /scenario-runs/{id}/finish`). The browser sends the moves of the
//! whole line and the final evaluation from the user's view. The server replays the moves, scores a
//! checkmate or stalemate itself, applies the pass rule and stores the run once.
use axum::http::StatusCode;
use serde::Serialize;
use shakmaty::{Chess, Color, Position};
use sqlx::PgPool;

use super::{
    rules::{self, MOVES_LIMIT},
    run_load::{self, user_color, RunRow},
};
use crate::{
    analysis::san::{from_fen, parse_move, san_of},
    error::AppError,
};

/// Centipawn bound, as for analysis.
const CP_LIMIT: i32 = 10_000;

/// Contract `debrief_facts`: what the browser needs to write the debrief. Scores are from the user's view.
#[derive(Debug, Clone, Serialize)]
pub struct DebriefFacts {
    pub theme: String,
    pub objective: String,
    pub start_cp: Option<i32>,
    pub final_cp: Option<i32>,
    pub final_mate: Option<i32>,
    pub user_moves_san: Vec<String>,
    pub engine_moves_san: Vec<String>,
    pub result: String,
}

/// Contract `POST /scenario-runs/{id}/finish` response.
#[derive(Debug, Serialize)]
pub struct Verdict {
    pub status: &'static str,
    pub final_cp: i32,
    pub debrief_facts: DebriefFacts,
}

/// Judges and stores a finished run. 409 `not_active` when the run has already ended.
pub async fn finish(
    db: &PgPool,
    run: &RunRow,
    moves_uci: &[String],
    final_cp: Option<i32>,
    final_mate: Option<i32>,
) -> Result<Verdict, AppError> {
    let not_active = || AppError::api(StatusCode::CONFLICT, "not_active", "This run has already ended.");
    if run.status != "active" {
        return Err(not_active());
    }
    let user = user_color(&run.fen);
    let (pos, user_moves_san, engine_moves_san) = replay(&run.fen, moves_uci)?;
    let (cp, mate) = final_view(&pos, user, final_cp, final_mate);
    let score = rules::user_score(cp, mate, true);
    let drawn = pos.is_stalemate() || pos.is_insufficient_material();
    let status = if rules::passes(&run.objective, score, drawn) { "passed" } else { "failed" };

    // Compare-and-set: of two finishes, only the one that finds the run still active stores.
    let stored = sqlx::query(
        "update scenario_runs set status = $2, moves_uci = $3, final_cp = $4 where id = $1 and status = 'active'",
    )
    .bind(run.id)
    .bind(status)
    .bind(moves_uci)
    .bind(score)
    .execute(db)
    .await?
    .rows_affected();
    if stored != 1 {
        return Err(not_active());
    }
    Ok(Verdict {
        status,
        final_cp: score,
        debrief_facts: DebriefFacts {
            theme: run.theme.clone(),
            objective: run.objective.clone(),
            start_cp: run.start_cp,
            final_cp: Some(score),
            final_mate: mate,
            user_moves_san,
            engine_moves_san,
            result: status.into(),
        },
    })
}

/// Replays the line from the run's position. Every move must be legal, the user moves first, and the
/// user makes at most `MOVES_LIMIT` moves. Returns the final position and both sides' moves in SAN.
fn replay(fen: &str, moves_uci: &[String]) -> Result<(Chess, Vec<String>, Vec<String>), AppError> {
    if moves_uci.len().div_ceil(2) > MOVES_LIMIT as usize {
        return Err(AppError::api(
            StatusCode::BAD_REQUEST,
            "illegal_move",
            format!("A run has at most {MOVES_LIMIT} of your moves."),
        ));
    }
    let mut pos = from_fen(fen)?;
    let (mut user_san, mut engine_san) = (Vec::new(), Vec::new());
    for (i, uci) in moves_uci.iter().enumerate() {
        let san = san_of(&pos, uci).map_err(|_| run_load::illegal())?;
        let mv = parse_move(&pos, uci).map_err(|_| run_load::illegal())?;
        pos.play_unchecked(mv);
        if i % 2 == 0 {
            user_san.push(san);
        } else {
            engine_san.push(san);
        }
    }
    Ok((pos, user_san, engine_san))
}

/// The final score from the user's view. A checkmate or a stalemate is scored here, never taken from
/// the browser. A mate of -1 means the user is checkmated; +1 means the user mated.
fn final_view(pos: &Chess, user: Color, cp: Option<i32>, mate: Option<i32>) -> (Option<i32>, Option<i32>) {
    if pos.is_checkmate() {
        return (None, Some(if pos.turn() == user { -1 } else { 1 }));
    }
    if pos.is_stalemate() {
        return (Some(0), None);
    }
    (cp.map(|c| c.clamp(-CP_LIMIT, CP_LIMIT)), mate)
}

#[cfg(test)]
mod tests {
    use super::*;

    const MATE_FEN: &str = "6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1";

    fn moves(list: &[&str]) -> Vec<String> {
        list.iter().map(|s| s.to_string()).collect()
    }

    #[test]
    fn replay_gives_both_sides_sans_user_first() {
        let (pos, user, engine) = replay(MATE_FEN, &moves(&["d1d8"])).unwrap();
        assert_eq!(user, vec!["Rd8#"]);
        assert!(engine.is_empty());
        assert!(pos.is_checkmate());
    }

    #[test]
    fn an_illegal_move_is_refused() {
        assert!(replay(MATE_FEN, &moves(&["a1a2"])).is_err(), "no rook on a1");
    }

    #[test]
    fn the_user_may_make_at_most_twelve_moves() {
        // 25 plies: 13 user moves. Legality is not reached because the count is refused first.
        let line = vec!["a1a2".to_string(); 25];
        assert!(replay(MATE_FEN, &line).is_err());
    }

    #[test]
    fn a_checkmate_is_scored_by_the_server() {
        let (pos, _, _) = replay(MATE_FEN, &moves(&["d1d8"])).unwrap();
        // The user mated, so the browser's +50 is ignored and the user's view is +1 mate.
        let (cp, mate) = final_view(&pos, Color::White, Some(50), None);
        assert_eq!((cp, mate), (None, Some(1)));
        assert_eq!(rules::user_score(cp, mate, true), 10_000);
    }
}
