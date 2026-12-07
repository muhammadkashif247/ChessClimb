//! Own-blunder puzzle construction from one `move_analysis` row (spec 05). Pure: no database.
use shakmaty::{san::SanPlus, CastlingMode, Chess, Move, Position};
use uuid::Uuid;

use crate::analysis::san::{from_fen, parse_move};

/// A blunder or mistake the user made, with the game tags at that ply.
#[derive(Debug, Clone, sqlx::FromRow)]
pub struct Candidate {
    pub game_id: Uuid,
    pub ply: i32,
    pub fen_before: String,
    pub best_uci: String,
    pub pv_san: Vec<String>,
    pub win_before: f64,
    pub win_after: f64,
    pub label: String,
    pub tags: Vec<String>,
}

/// A puzzle ready to insert.
#[derive(Debug, Clone, PartialEq)]
pub struct OwnPuzzle {
    pub id: String,
    pub fen: String,
    pub moves: Vec<String>,
    pub rating: i32,
    pub themes: Vec<String>,
}

const MIN_WIN_BEFORE: f64 = 30.0;
const MIN_DROP: f64 = 15.0;
/// The user's best move plus the engine's next two plies, so the puzzle is user, reply, user.
const LINE_PLIES: usize = 3;
const RATING_OFFSET: i32 = 300;
const RATING_MIN: i32 = 400;
const RATING_MAX: i32 = 2400;

/// The puzzle for `c`, or None when the move is not a puzzle: a small drop, a position already lost,
/// or a quiet best move (no capture or check).
pub fn build(c: &Candidate, game_rating: i32) -> Option<OwnPuzzle> {
    let is_error = c.label == "mistake" || c.label == "blunder";
    if !is_error || c.win_before < MIN_WIN_BEFORE || c.win_before - c.win_after < MIN_DROP {
        return None;
    }
    let start = from_fen(&c.fen_before).ok()?;
    let best = parse_move(&start, &c.best_uci).ok()?;
    if !is_tactical(&start, best) {
        return None;
    }
    Some(OwnPuzzle {
        id: format!("own-{}-{}", c.game_id, c.ply),
        fen: c.fen_before.clone(),
        moves: line(&start, c)?,
        rating: (game_rating + RATING_OFFSET).clamp(RATING_MIN, RATING_MAX),
        themes: themes(&c.tags),
    })
}

/// The best move and the next plies of the engine line, in UCI, trimmed to an odd length.
fn line(start: &Chess, c: &Candidate) -> Option<Vec<String>> {
    let mut pos = start.clone();
    let best = parse_move(&pos, &c.best_uci).ok()?;
    let mut moves = vec![c.best_uci.clone()];
    pos.play_unchecked(best);
    for san in c.pv_san.iter().skip(1).take(LINE_PLIES - 1) {
        let Some(mv) = SanPlus::from_ascii(san.as_bytes()).ok().and_then(|s| s.san.to_move(&pos).ok()) else {
            break;
        };
        moves.push(mv.to_uci(CastlingMode::Standard).to_string());
        pos.play_unchecked(mv);
    }
    if moves.len() % 2 == 0 {
        moves.pop();
    }
    Some(moves)
}

/// Puzzle themes for the game tags of the ply.
pub fn themes(tags: &[String]) -> Vec<String> {
    [
        ("hung_piece", "hangingPiece"),
        ("missed_mate", "mate"),
        ("missed_tactic", "tactic"),
        ("opening_error", "opening"),
    ]
    .iter()
    .filter(|(tag, _)| tags.iter().any(|t| t == tag))
    .map(|(_, theme)| theme.to_string())
    .collect()
}

fn is_tactical(pos: &Chess, mv: Move) -> bool {
    if mv.is_capture() {
        return true;
    }
    let mut next = pos.clone();
    next.play_unchecked(mv);
    next.is_check()
}

#[cfg(test)]
mod tests {
    use super::*;

    const MATE_FEN: &str = "6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1";
    const START_FEN: &str = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";

    fn candidate(fen: &str, best: &str, pv: &[&str], tags: &[&str]) -> Candidate {
        Candidate {
            game_id: Uuid::nil(),
            ply: 4,
            fen_before: fen.into(),
            best_uci: best.into(),
            pv_san: pv.iter().map(|s| s.to_string()).collect(),
            win_before: 60.0,
            win_after: 10.0,
            label: "blunder".into(),
            tags: tags.iter().map(|s| s.to_string()).collect(),
        }
    }

    #[test]
    fn a_mate_missed_is_a_one_move_puzzle_with_a_mate_theme() {
        let c = candidate(MATE_FEN, "d1d8", &["Rd8#"], &["missed_mate"]);
        let p = build(&c, 1000).unwrap();
        assert_eq!(p.id, "own-00000000-0000-0000-0000-000000000000-4");
        assert_eq!(p.moves, vec!["d1d8"]);
        assert_eq!(p.fen, MATE_FEN);
        assert_eq!(p.themes, vec!["mate"]);
        assert_eq!(p.rating, 1300);
    }

    #[test]
    fn the_rating_is_clamped_to_the_puzzle_range() {
        let c = candidate(MATE_FEN, "d1d8", &["Rd8#"], &[]);
        assert_eq!(build(&c, 2300).unwrap().rating, 2400);
        assert_eq!(build(&c, 50).unwrap().rating, 400);
    }

    #[test]
    fn the_line_is_user_reply_user_and_odd_length() {
        let pv = ["e4", "e5", "Nf3", "Nc6", "Bc4", "Bc5"];
        let start = Chess::default();
        let full = candidate(START_FEN, "e2e4", &pv, &[]);
        assert_eq!(line(&start, &full).unwrap(), vec!["e2e4", "e7e5", "g1f3"]);
        let short = candidate(START_FEN, "e2e4", &pv[..2], &[]);
        assert_eq!(line(&start, &short).unwrap(), vec!["e2e4"]);
    }

    #[test]
    fn hanging_and_opening_tags_map_to_lichess_themes() {
        let tags = ["hung_piece".to_string(), "opening_error".to_string(), "fast_blunder".to_string()];
        assert_eq!(themes(&tags), vec!["hangingPiece", "opening"]);
        assert!(themes(&[]).is_empty());
    }

    #[test]
    fn a_quiet_best_move_or_a_small_drop_is_not_a_puzzle() {
        let quiet = candidate(START_FEN, "g1f3", &["Nf3"], &[]);
        assert!(build(&quiet, 1000).is_none());
        let mut small = candidate(MATE_FEN, "d1d8", &["Rd8#"], &[]);
        small.win_after = 50.0;
        assert!(build(&small, 1000).is_none());
        let mut inaccuracy = candidate(MATE_FEN, "d1d8", &["Rd8#"], &[]);
        inaccuracy.label = "inaccuracy".into();
        assert!(build(&inaccuracy, 1000).is_none());
    }
}
