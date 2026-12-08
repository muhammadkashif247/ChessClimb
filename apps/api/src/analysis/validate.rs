//! Checks a posted `evals` array against its game (spec 09): one per position, legal best moves, a
//! PV of at most 10 moves, scores clamped to ±10000, and terminal positions scored by the server.
use shakmaty::Chess;

use super::{eval_type::Eval, evals::terminal, san::parse_move};

pub const PV_LIMIT: usize = 10;
pub const CP_LIMIT: i32 = 10_000;
pub const MATE_LIMIT: i32 = 500;

/// The evals to store for `positions` (the game's `ply_count + 1` positions). The message on error
/// names the first problem.
pub fn normalise(positions: &[Chess], evals: Vec<Eval>) -> Result<Vec<Eval>, String> {
    if evals.len() != positions.len() {
        return Err(format!("expected {} evals, got {}", positions.len(), evals.len()));
    }
    positions
        .iter()
        .zip(evals)
        .enumerate()
        .map(|(i, (pos, eval))| {
            if let Some(end) = terminal(pos) {
                return Ok(end);
            }
            if parse_move(pos, &eval.best_uci).is_err() {
                return Err(format!("best move {:?} at position {i} is not legal", eval.best_uci));
            }
            Ok(Eval {
                best_uci: eval.best_uci,
                cp: eval.cp.map(|cp| cp.clamp(-CP_LIMIT, CP_LIMIT)),
                mate: eval.mate.map(|m| m.clamp(-MATE_LIMIT, MATE_LIMIT)),
                pv_uci: eval.pv_uci.into_iter().take(PV_LIMIT).collect(),
            })
        })
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::analysis::san::replay;

    fn ev(best: &str, cp: Option<i32>) -> Eval {
        Eval {
            best_uci: best.into(),
            cp,
            mate: None,
            pv_uci: vec![],
        }
    }

    fn start_and_one_move() -> Vec<Chess> {
        replay(&["e2e4".to_string()]).unwrap()
    }

    #[test]
    fn the_count_must_match_the_positions() {
        let positions = start_and_one_move();
        assert!(normalise(&positions, vec![ev("e2e4", Some(20))]).is_err());
    }

    #[test]
    fn a_best_move_must_be_legal_where_it_is_given() {
        let positions = start_and_one_move();
        let illegal = vec![ev("e2e5", Some(20)), ev("", Some(10))];
        assert!(normalise(&positions, illegal).unwrap_err().contains("not legal"));
    }

    #[test]
    fn scores_are_clamped_and_pvs_truncated() {
        let positions = start_and_one_move();
        let long_pv = Eval {
            pv_uci: vec!["e2e4".into(); 14],
            ..ev("e2e4", Some(99_999))
        };
        let out = normalise(&positions, vec![long_pv, ev("e7e5", Some(-99_999))]).unwrap();
        assert_eq!(out[0].cp, Some(CP_LIMIT));
        assert_eq!(out[0].pv_uci.len(), PV_LIMIT);
        assert_eq!(out[1].cp, Some(-CP_LIMIT));
    }

    #[test]
    fn mate_distances_are_clamped() {
        let positions = start_and_one_move();
        let far = Eval {
            mate: Some(9_999),
            ..ev("e2e4", None)
        };
        let out = normalise(&positions, vec![far, ev("e7e5", None)]).unwrap();
        assert_eq!(out[0].mate, Some(MATE_LIMIT));
    }

    #[test]
    fn terminal_positions_ignore_the_posted_eval() {
        // Fool's mate: white is checkmated, so the posted +500 is replaced by the server's mate score.
        let moves: Vec<String> = ["f2f3", "e7e5", "g2g4", "d8h4"].iter().map(|s| s.to_string()).collect();
        let positions = replay(&moves).unwrap();
        let evals = vec![
            ev("e2e4", Some(0)),
            ev("e7e5", Some(0)),
            ev("g2g4", Some(0)),
            ev("d8h4", Some(0)),
            ev("", Some(500)),
        ];
        let out = normalise(&positions, evals).unwrap();
        assert_eq!(out.last().unwrap().mate, Some(0));
        assert_eq!(out.last().unwrap().cp, None);
    }
}
