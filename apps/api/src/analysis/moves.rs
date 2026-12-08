use anyhow::Result;
use shakmaty::{Chess, Color, Position};

use super::{
    san::{fen_of, pv_san, san_of},
    win::{classify, win_percent, Label},
};
use crate::analysis::eval_type::Eval;

/// How many plies of the engine's line are stored for each move.
pub const PV_PLIES: usize = 6;

/// One `move_analysis` row: a move the user played, with the engine's view before and after it.
/// Scores are from the user's point of view.
#[derive(Debug, Clone)]
pub struct MoveRow {
    pub ply: i32,
    pub fen_before: String,
    pub played_uci: String,
    pub played_san: String,
    pub best_uci: String,
    pub best_san: String,
    pub pv_san: Vec<String>,
    pub cp_before: Option<i32>,
    pub mate_before: Option<i32>,
    pub cp_after: Option<i32>,
    pub mate_after: Option<i32>,
    pub win_before: f64,
    pub win_after: f64,
    pub label: Label,
    pub time_spent: Option<f32>,
}

impl MoveRow {
    pub fn drop(&self) -> f64 {
        self.win_before - self.win_after
    }
}

/// A score from the user's point of view. `user_to_move` says whose turn the eval is for.
pub fn user_view(eval: &Eval, user_to_move: bool) -> (Option<i32>, Option<i32>) {
    if user_to_move {
        (eval.cp, eval.mate)
    } else {
        (eval.cp.map(|c| -c), eval.mate.map(|m| -m))
    }
}

/// Builds a row for each ply the user moved. `positions` and `evals` have `moves_uci.len() + 1`
/// entries; `my_times[k]` is the time of the user's k-th move.
pub fn build(
    moves_uci: &[String],
    my_times: &[f32],
    user: Color,
    positions: &[Chess],
    evals: &[Eval],
) -> Result<Vec<MoveRow>> {
    let mut rows = Vec::new();
    for (ply, played) in moves_uci.iter().enumerate() {
        let pos = &positions[ply];
        if pos.turn() != user {
            continue;
        }
        let before = &evals[ply];
        let after = &evals[ply + 1];
        let (cp_before, mate_before) = user_view(before, true);
        let (cp_after, mate_after) = user_view(after, false);
        let win_before = win_percent(before);
        let win_after = 100.0 - win_percent(after);
        let label = classify(win_before - win_after, played == &before.best_uci);
        rows.push(MoveRow {
            ply: ply as i32,
            fen_before: fen_of(pos),
            played_uci: played.clone(),
            played_san: san_of(pos, played)?,
            best_uci: before.best_uci.clone(),
            best_san: san_of(pos, &before.best_uci)?,
            pv_san: pv_san(pos, &before.pv_uci, PV_PLIES),
            cp_before,
            mate_before,
            cp_after,
            mate_after,
            win_before,
            win_after,
            label,
            time_spent: my_times.get(ply / 2).copied(),
        });
    }
    Ok(rows)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::analysis::san::{from_fen, replay};

    fn eval(best: &str, cp: i32) -> Eval {
        Eval {
            best_uci: best.into(),
            cp: Some(cp),
            mate: None,
            pv_uci: vec![best.into()],
        }
    }

    #[test]
    fn user_view_flips_for_the_opponent_to_move() {
        let e = eval("e7e5", 40);
        assert_eq!(user_view(&e, true), (Some(40), None));
        assert_eq!(user_view(&e, false), (Some(-40), None));
    }

    #[test]
    fn only_the_users_moves_get_rows_with_their_time() {
        // White plays the engine's move 1. e4 and black replies.
        let moves: Vec<String> = ["e2e4", "e7e5", "g1f3"].iter().map(|s| s.to_string()).collect();
        let positions = replay(&moves).unwrap();
        let evals = vec![eval("e2e4", 0), eval("e7e5", -60), eval("g1f3", -10), eval("b8c6", -20)];
        let rows = build(&moves, &[9.0, 7.5], Color::White, &positions, &evals).unwrap();
        assert_eq!(rows.iter().map(|r| r.ply).collect::<Vec<_>>(), vec![0, 2]);
        assert_eq!(rows[0].played_san, "e4");
        assert_eq!(rows[0].time_spent, Some(9.0));
        assert_eq!(rows[1].time_spent, Some(7.5));
        // Black's -60 (black's view) is +60 for the user after 1. e4.
        assert_eq!(rows[0].cp_after, Some(60));
        assert_eq!(rows[0].label, Label::Best);
    }

    #[test]
    fn a_hanging_move_is_labelled_a_blunder_with_san() {
        // White plays Qxd8+ where the engine prefers Kf1 (+30); the reply then leaves white at -900.
        let start = from_fen("3r2k1/8/8/8/8/8/8/3QK3 w - - 0 1").unwrap();
        let moves = vec!["d1d8".to_string()];
        let positions = vec![start.clone(), from_fen("3Q2k1/8/8/8/8/8/8/4K3 b - - 0 1").unwrap()];
        let evals = vec![
            Eval {
                best_uci: "e1f1".into(),
                cp: Some(30),
                mate: None,
                pv_uci: vec!["e1f1".into()],
            },
            Eval {
                best_uci: "g8h8".into(),
                cp: Some(900),
                mate: None,
                pv_uci: vec![],
            },
        ];
        let rows = build(&moves, &[1.0], Color::White, &positions, &evals).unwrap();
        assert_eq!(rows[0].played_san, "Qxd8+");
        assert_eq!(rows[0].best_san, "Kf1");
        assert_eq!(rows[0].label, Label::Blunder);
        assert_eq!(rows[0].time_spent, Some(1.0));
    }
}
