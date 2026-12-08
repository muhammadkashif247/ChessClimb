//! Terminal positions: the server scores these itself, so a posted eval cannot fake them.
use shakmaty::{Chess, Position};

use super::eval_type::Eval;

/// Checkmate or stalemate, from the side to move's view. None for any other position.
pub fn terminal(pos: &Chess) -> Option<Eval> {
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
