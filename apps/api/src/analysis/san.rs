//! UCI ↔ position helpers shared by the analysis, the tags and the review page.
use std::str::FromStr;

use anyhow::{Context, Result};
use shakmaty::{fen::Fen, san::SanPlus, uci::UciMove, CastlingMode, Chess, EnPassantMode, Move, Position};

pub const START_FEN: &str = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";

/// The positions of a game: element `i` is the position before ply `i`; the last is the final one.
/// Games are played from the standard start, as chess.com games are.
pub fn replay(moves_uci: &[String]) -> Result<Vec<Chess>> {
    let mut pos = Chess::default();
    let mut positions = Vec::with_capacity(moves_uci.len() + 1);
    positions.push(pos.clone());
    for uci in moves_uci {
        let mv = parse_move(&pos, uci)?;
        pos.play_unchecked(mv);
        positions.push(pos.clone());
    }
    Ok(positions)
}

/// The position of a FEN string. Used by tests and by callers that start from a stored FEN.
pub fn from_fen(fen: &str) -> Result<Chess> {
    let setup: Fen = fen.parse().with_context(|| format!("bad FEN {fen:?}"))?;
    setup.into_position(CastlingMode::Standard).context("illegal position")
}

pub fn parse_move(pos: &Chess, uci: &str) -> Result<Move> {
    let parsed = UciMove::from_str(uci).with_context(|| format!("bad UCI move {uci:?}"))?;
    parsed.to_move(pos).with_context(|| format!("illegal move {uci:?}"))
}

pub fn fen_of(pos: &Chess) -> String {
    Fen::from_position(pos, EnPassantMode::Legal).to_string()
}

/// SAN with check or mate marks for `uci` played in `pos`. An empty move gives an empty string.
pub fn san_of(pos: &Chess, uci: &str) -> Result<String> {
    if uci.is_empty() {
        return Ok(String::new());
    }
    let mv = parse_move(pos, uci)?;
    Ok(SanPlus::from_move(pos.clone(), mv).to_string())
}

/// The first `limit` plies of a principal variation in SAN, starting from `pos`.
pub fn pv_san(pos: &Chess, pv_uci: &[String], limit: usize) -> Vec<String> {
    let mut cur = pos.clone();
    let mut out = Vec::new();
    for uci in pv_uci.iter().take(limit) {
        let Ok(mv) = parse_move(&cur, uci) else {
            break;
        };
        out.push(SanPlus::from_move_and_play_unchecked(&mut cur, mv).to_string());
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn replay_gives_one_position_per_ply_plus_one() {
        let moves: Vec<String> = ["e2e4", "e7e5", "g1f3"].iter().map(|s| s.to_string()).collect();
        let positions = replay(&moves).unwrap();
        assert_eq!(positions.len(), 4);
        assert_eq!(fen_of(&positions[0]), START_FEN);
        assert_eq!(san_of(&positions[2], "g1f3").unwrap(), "Nf3");
    }

    #[test]
    fn san_marks_check_and_mate() {
        let pos = from_fen("6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1").unwrap();
        assert_eq!(san_of(&pos, "d1d8").unwrap(), "Rd8#");
    }

    #[test]
    fn pv_is_converted_move_by_move() {
        let pos = Chess::default();
        let pv: Vec<String> = ["e2e4", "e7e5", "g1f3", "b8c6", "f1c4", "f8c5", "c2c3", "g8f6"]
            .iter()
            .map(|s| s.to_string())
            .collect();
        let san = pv_san(&pos, &pv, 6);
        assert_eq!(san, vec!["e4", "e5", "Nf3", "Nc6", "Bc4", "Bc5"]);
    }
}
