use anyhow::Result;
use shakmaty::{Chess, Position};
use sqlx::PgPool;

use super::san::fen_of;
use crate::engine::{eval_cached, eval_leased, Eval, EnginePool, Lease};

/// Evaluates every position of a game in order on one lease. Checkmate and stalemate are scored
/// without the engine.
pub async fn evaluate(db: &PgPool, lease: &mut Lease, positions: &[Chess], depth: u32) -> Result<Vec<Eval>> {
    let mut evals = Vec::with_capacity(positions.len());
    for pos in positions {
        let eval = match terminal(pos) {
            Some(end) => end,
            None => eval_cached(db, lease, &fen_of(pos), depth).await?,
        };
        evals.push(eval);
    }
    Ok(evals)
}

/// `evaluate` for analysis: each engine search takes its own lease, so interactive requests can take a
/// process between positions. Cache hits and terminal positions take none.
pub async fn evaluate_pooled(db: &PgPool, pool: &EnginePool, positions: &[Chess], depth: u32) -> Result<Vec<Eval>> {
    let mut evals = Vec::with_capacity(positions.len());
    for pos in positions {
        let eval = match terminal(pos) {
            Some(end) => end,
            None => eval_leased(db, pool, &fen_of(pos), depth).await?,
        };
        evals.push(eval);
    }
    Ok(evals)
}

fn terminal(pos: &Chess) -> Option<Eval> {
    let (cp, mate) = if pos.is_checkmate() {
        (None, Some(0))
    } else if pos.is_stalemate() {
        (Some(0), None)
    } else {
        return None;
    };
    Some(Eval {
        best_uci: String::new(),
        cp,
        mate,
        pv_uci: Vec::new(),
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::analysis::san::from_fen;

    #[test]
    fn checkmate_and_stalemate_are_terminal() {
        let mated = from_fen("7k/6Q1/6K1/8/8/8/8/8 b - - 0 1").unwrap();
        let stalemated = from_fen("7k/5Q2/6K1/8/8/8/8/8 b - - 0 1").unwrap();
        assert_eq!(terminal(&mated).unwrap().mate, Some(0));
        assert_eq!(terminal(&stalemated).unwrap().cp, Some(0));
        assert!(terminal(&Chess::default()).is_none());
    }
}
