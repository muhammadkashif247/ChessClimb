//! Game tags (spec 02): per-ply tags on the user's moves and whole-game tags (ply -1).
mod piece;
pub mod rules;
mod tactical;
#[cfg(test)]
mod tests;

use serde_json::{json, Value};
use shakmaty::{Chess, Color, Position};

use super::{moves::{user_view, MoveRow}, san::parse_move, win::Label};
use crate::analysis::eval_type::Eval;

/// One `game_tags` row.
#[derive(Debug, Clone, PartialEq)]
pub struct Tag {
    pub tag: &'static str,
    pub ply: i32,
    pub detail: Option<Value>,
}

/// Everything the tags read from one analysed game. `positions` and `evals` have one more entry
/// than the game has plies.
pub struct GameFacts<'a> {
    pub user: Color,
    pub positions: &'a [Chess],
    pub evals: &'a [Eval],
    pub moves: &'a [MoveRow],
    pub result: &'a str,
    pub my_result_code: &'a str,
    pub base_seconds: f64,
    pub my_clocks: &'a [f32],
}

pub fn compute(f: &GameFacts) -> Vec<Tag> {
    let mut tags: Vec<Tag> = f.moves.iter().flat_map(|mv| move_tags(f, mv)).collect();
    tags.extend(game_tags(f));
    tags
}

fn move_tags(f: &GameFacts, mv: &MoveRow) -> Vec<Tag> {
    let ply = mv.ply as usize;
    let mut out = Vec::new();
    if mv.label == Label::Blunder && hangs_piece(f, ply) {
        out.push(tag("hung_piece", mv.ply));
    }
    if rules::missed_mate(mv.mate_before, mv.mate_after) {
        out.push(tag("missed_mate", mv.ply));
    } else if rules::missed_tactic(mv.drop(), mv.win_before, best_is_tactical(f, mv)) {
        out.push(tag("missed_tactic", mv.ply));
    }
    if rules::opening_error(mv.label, ply) {
        out.push(tag("opening_error", mv.ply));
    }
    if rules::fast_blunder(mv.label, mv.time_spent) {
        out.push(tag("fast_blunder", mv.ply));
    }
    out
}

/// The opponent's best reply after the user's move (`ply + 1`) captures a user piece that is hanging.
fn hangs_piece(f: &GameFacts, ply: usize) -> bool {
    let reply_uci = &f.evals[ply + 1].best_uci;
    let after = &f.positions[ply + 1];
    parse_move(after, reply_uci).is_ok_and(|reply| piece::hung_piece(after, reply, f.user))
}

fn best_is_tactical(f: &GameFacts, mv: &MoveRow) -> bool {
    let pos = &f.positions[mv.ply as usize];
    parse_move(pos, &mv.best_uci).is_ok_and(|best| tactical::is_tactical(pos, best))
}

fn game_tags(f: &GameFacts) -> Vec<Tag> {
    let lost = f.result == "loss";
    let won = f.result == "win";
    let last = f.positions.len() - 1;
    let (cp, mate) = user_view(&f.evals[last], f.positions[last].turn() == f.user);
    let mut out = Vec::new();
    if rules::early_resign(lost, f.my_result_code == "resigned", cp, mate) {
        out.push(tag("early_resign", -1));
    }
    let chance = f.moves.iter().find(|m| rules::conversion_chance(m.cp_before, m.mate_before));
    if let (Some(chance), false) = (chance, won) {
        out.push(Tag {
            tag: "failed_conversion",
            ply: -1,
            detail: Some(json!({"ply": chance.ply, "cp": chance.cp_before})),
        });
    }
    if rules::unused_clock_loss(lost, f.my_clocks.last().copied(), f.base_seconds) {
        out.push(tag("unused_clock_loss", -1));
    }
    if rules::early_loss(lost, last) {
        out.push(tag("early_loss", -1));
    }
    out
}

fn tag(name: &'static str, ply: i32) -> Tag {
    Tag {
        tag: name,
        ply,
        detail: None,
    }
}
