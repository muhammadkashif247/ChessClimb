//! Options for the safety-check drill's threat question (spec 05), built from the position with shakmaty.
use rand::seq::SliceRandom;
use serde::Serialize;
use shakmaty::{Chess, Color, Position, Role, Square};

/// Id of the "nothing big" option, used when no piece is a threat.
pub const NOTHING: &str = "none";
const MAX_DISTRACTORS: usize = 3;

/// One option of the threat question. A piece option's id is its square.
#[derive(Debug, Clone, Serialize, PartialEq)]
pub struct DrillOption {
    pub id: String,
    pub text: String,
}

/// The options (in random order) and the id of the correct one.
pub struct Built {
    pub options: Vec<DrillOption>,
    pub correct: String,
}

/// One user piece (never the king) with its threat facts.
#[derive(Debug, Clone)]
struct Piece {
    square: Square,
    role: Role,
    /// The lowest-value opponent piece attacking this square, with its square.
    attacker: Option<(Role, Square)>,
    defended: bool,
}

impl Piece {
    /// A threat is attacked and either undefended or attacked by a lower-value piece.
    fn is_threat(&self) -> bool {
        match self.attacker {
            Some((role, _)) => !self.defended || value(role) < value(self.role),
            None => false,
        }
    }
}

/// Material value used by the drill: P=1, N=3, B=3, R=5, Q=9.
fn value(role: Role) -> u8 {
    match role {
        Role::Pawn => 1,
        Role::Knight | Role::Bishop => 3,
        Role::Rook => 5,
        Role::Queen => 9,
        Role::King => 0,
    }
}

fn name(role: Role) -> &'static str {
    match role {
        Role::Pawn => "pawn",
        Role::Knight => "knight",
        Role::Bishop => "bishop",
        Role::Rook => "rook",
        Role::Queen => "queen",
        Role::King => "king",
    }
}

fn pieces(pos: &Chess, user: Color) -> Vec<Piece> {
    let board = pos.board();
    let occupied = board.occupied();
    let foe = user.other();
    board
        .by_color(user)
        .without(board.kings())
        .into_iter()
        .filter_map(|square| {
            let role = board.piece_at(square)?.role;
            let attacker = board
                .attacks_to(square, foe, occupied)
                .into_iter()
                .filter_map(|from| board.piece_at(from).map(|p| (p.role, from)))
                .min_by_key(|(role, _)| value(*role));
            let defended = !board.attacks_to(square, user, occupied).is_empty();
            Some(Piece {
                square,
                role,
                attacker,
                defended,
            })
        })
        .collect()
}

/// The question's options for the user (`user` to move in `pos`), in random order.
pub fn build(pos: &Chess, user: Color) -> Built {
    let all = pieces(pos, user);
    let threat = all.iter().filter(|p| p.is_threat()).max_by_key(|p| value(p.role));
    let mut options = Vec::new();
    let correct = match threat.and_then(|p| p.attacker.map(|a| (p, a))) {
        Some((p, (role, from))) => {
            options.push(DrillOption {
                id: p.square.to_string(),
                text: format!("Your {} on {} is attacked by the {} on {from}", name(p.role), p.square, name(role)),
            });
            p.square.to_string()
        }
        None => {
            options.push(DrillOption {
                id: NOTHING.into(),
                text: "Nothing big — find your best move".into(),
            });
            NOTHING.into()
        }
    };
    let mut rest: Vec<&Piece> = all.iter().filter(|p| !p.is_threat()).collect();
    // Attacked but defended pieces make the most plausible distractors, so they come first.
    rest.sort_by_key(|p| p.attacker.is_none());
    for p in rest.into_iter().take(MAX_DISTRACTORS) {
        options.push(DrillOption {
            id: p.square.to_string(),
            text: if p.attacker.is_some() {
                format!("Your {} on {} is attacked but defended", name(p.role), p.square)
            } else {
                format!("Your {} on {} is not attacked", name(p.role), p.square)
            },
        });
    }
    options.shuffle(&mut rand::thread_rng());
    Built { options, correct }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::analysis::san::from_fen;

    fn built(fen: &str) -> Built {
        build(&from_fen(fen).unwrap(), Color::White)
    }

    #[test]
    fn an_undefended_attacked_piece_is_the_threat() {
        // Black pawn d4 attacks the white knight on c3, which nothing defends.
        let b = built("4k3/8/8/8/3p4/2N5/8/4K3 w - - 0 1");
        assert_eq!(b.correct, "c3");
        let correct = b.options.iter().find(|o| o.id == "c3").unwrap();
        assert_eq!(correct.text, "Your knight on c3 is attacked by the pawn on d4");
    }

    #[test]
    fn a_defended_piece_attacked_by_an_equal_piece_is_a_distractor() {
        // A bishop attacks the knight on c3 but the pawn on b2 defends it: no threat.
        let b = built("4k3/8/8/4b3/8/2N5/1P6/4K3 w - - 0 1");
        assert_eq!(b.correct, NOTHING);
        let distractor = b.options.iter().find(|o| o.id == "c3").unwrap();
        assert_eq!(distractor.text, "Your knight on c3 is attacked but defended");
    }

    #[test]
    fn nothing_attacked_gives_the_nothing_big_answer() {
        let b = built("4k3/8/8/8/8/8/8/R3K3 w - - 0 1");
        assert_eq!(b.correct, NOTHING);
        assert!(b.options.iter().any(|o| o.id == NOTHING && o.text.starts_with("Nothing big")));
        assert!(b.options.iter().any(|o| o.id == "a1"));
    }
}
