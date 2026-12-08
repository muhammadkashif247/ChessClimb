//! Tag tests on hand-made positions. Each board is a FEN with the side to move as the opponent of
//! the user's blunder, so `reply` is the opponent's best move there.
use shakmaty::{Color, Position};

use super::{compute, piece, tactical, GameFacts, Tag};
use crate::analysis::{
    moves,
    san::{from_fen, parse_move, replay, START_FEN},
};
use crate::analysis::eval_type::Eval;

fn hung(fen: &str, reply: &str) -> bool {
    let pos = from_fen(fen).unwrap();
    let mv = parse_move(&pos, reply).unwrap();
    piece::hung_piece(&pos, mv, Color::White)
}

#[test]
fn hung_piece_true_when_the_knight_is_undefended() {
    // Black knight takes the white knight on c3; nothing white attacks c3.
    assert!(hung("4k3/8/8/3n4/8/2N5/8/4K3 b - - 0 1", "d5c3"));
}

#[test]
fn hung_piece_false_when_an_equal_piece_recaptures() {
    // Same capture, but the pawn on b2 defends c3: knight for knight is an even trade.
    assert!(!hung("4k3/8/8/3n4/8/2N5/1P6/4K3 b - - 0 1", "d5c3"));
}

#[test]
fn hung_piece_true_when_a_cheaper_piece_takes_a_defended_queen() {
    // The pawn on e6 takes the queen on d5, which the rook on d1 defends. A pawn is worth less.
    assert!(hung("4k3/8/4p3/3Q4/8/8/8/3RK3 b - - 0 1", "e6d5"));
}

#[test]
fn hung_piece_false_for_a_pawn() {
    // A knight takes a pawn: only pieces worth at least 3 count.
    assert!(!hung("4k3/8/8/3n4/8/2P5/8/4K3 b - - 0 1", "d5c3"));
}

#[test]
fn tactical_best_move_is_a_capture_or_a_check() {
    let capture = from_fen("4k3/8/8/3p4/4P3/8/8/4K3 w - - 0 1").unwrap();
    let mv = parse_move(&capture, "e4d5").unwrap();
    assert!(tactical::is_tactical(&capture, mv));

    let check = from_fen("6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1").unwrap();
    let mv = parse_move(&check, "d1d8").unwrap();
    assert!(tactical::is_tactical(&check, mv));

    let start = from_fen(START_FEN).unwrap();
    let mv = parse_move(&start, "e2e4").unwrap();
    assert!(!tactical::is_tactical(&start, mv));
}

#[test]
fn a_short_loss_gets_early_loss_and_no_clock_tag() {
    let played: Vec<String> = ["e2e4", "e7e5"].iter().map(|s| s.to_string()).collect();
    let positions = replay(&played).unwrap();
    let evals: Vec<Eval> = (0..3)
        .map(|_| Eval {
            best_uci: String::new(),
            cp: Some(0),
            mate: None,
            pv_uci: vec![],
        })
        .collect();
    let facts = GameFacts {
        user: Color::White,
        positions: &positions,
        evals: &evals,
        moves: &[],
        result: "loss",
        my_result_code: "checkmated",
        base_seconds: 600.0,
        my_clocks: &[100.0],
    };
    let tags: Vec<&str> = compute(&facts).iter().map(|t| t.tag).collect();
    assert_eq!(tags, vec!["early_loss"]);
}

fn ev(best: &str, cp: Option<i32>, mate: Option<i32>) -> Eval {
    Eval {
        best_uci: best.into(),
        cp,
        mate,
        pv_uci: vec![best.into()],
    }
}

/// Plays `moves` from `start`, builds the user's move rows from `evals` and computes the tags.
fn tags_of(start: &str, moves: &[&str], user: Color, evals: &[Eval], result: &str) -> Vec<Tag> {
    let moves: Vec<String> = moves.iter().map(|s| s.to_string()).collect();
    let mut positions = vec![from_fen(start).unwrap()];
    for uci in &moves {
        let mut next = positions.last().unwrap().clone();
        let mv = parse_move(&next, uci).unwrap();
        next.play_unchecked(mv);
        positions.push(next);
    }
    let rows = moves::build(&moves, &[], user, &positions, evals).unwrap();
    let facts = GameFacts {
        user,
        positions: &positions,
        evals,
        moves: &rows,
        result,
        my_result_code: "checkmated",
        base_seconds: 600.0,
        my_clocks: &[],
    };
    compute(&facts)
}

fn has(tags: &[Tag], name: &str, ply: i32) -> bool {
    tags.iter().any(|t| t.tag == name && t.ply == ply)
}

#[test]
fn missed_mate_when_the_engine_mates_and_the_move_does_not() {
    // White has mate in one (Rd8#) and plays the quiet g3.
    let start = "6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1";
    let evals = [ev("d1d8", None, Some(1)), ev("", Some(0), None)];
    let tags = tags_of(start, &["g2g3"], Color::White, &evals, "loss");
    assert!(has(&tags, "missed_mate", 0));
    assert!(!has(&tags, "missed_tactic", 0), "a missed mate is not also a missed tactic");
}

#[test]
fn missed_tactic_when_the_engine_checks_and_the_move_drops_the_win() {
    // The engine's Rd8+ is a check and wins 500 cp; the quiet g3 throws that away.
    let start = "6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1";
    let evals = [ev("d1d8", Some(500), None), ev("", Some(500), None)];
    let tags = tags_of(start, &["g2g3"], Color::White, &evals, "loss");
    assert!(has(&tags, "missed_tactic", 0));
}

#[test]
fn failed_conversion_needs_a_big_lead_and_a_result_other_than_a_win() {
    let start = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";
    let evals = [ev("d2d4", Some(400), None), ev("", Some(0), None)];
    let lost = tags_of(start, &["e2e4"], Color::White, &evals, "loss");
    let detail = lost.iter().find(|t| t.tag == "failed_conversion").expect("tag");
    assert_eq!(detail.ply, -1);
    assert_eq!(detail.detail.as_ref().unwrap()["ply"], 0);
    assert_eq!(detail.detail.as_ref().unwrap()["cp"], 400);

    let won = tags_of(start, &["e2e4"], Color::White, &evals, "win");
    assert!(!won.iter().any(|t| t.tag == "failed_conversion"));
}
