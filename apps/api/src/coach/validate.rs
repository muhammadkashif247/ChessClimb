//! Rule zero for LLM text: every SAN-like token must be a move the engine supplied (spec 03).
use std::{collections::HashSet, sync::OnceLock};

use regex::Regex;

fn pattern() -> &'static Regex {
    static RE: OnceLock<Regex> = OnceLock::new();
    // Pieces may be written in lowercase (`nf3`); a bare file is a pawn move (`exd5`), never a piece.
    RE.get_or_init(|| {
        Regex::new(r"\b((?:[KQRBNkqrbn][a-h]?[1-8]?x?|[a-h]?[1-8]?x?)[a-h][1-8](?:=[QRBN])?[+#]?|O-O(?:-O)?|0-0(?:-0)?)\b")
            .expect("valid regex")
    })
}

/// The SAN-like tokens in `text`, in order.
pub fn tokens(text: &str) -> Vec<&str> {
    pattern().find_iter(text).map(|m| m.as_str()).collect()
}

/// A move without its check or mate mark: `Qxf6#` becomes `Qxf6`.
pub fn bare(san: &str) -> &str {
    san.trim_end_matches(['+', '#'])
}

/// True when every token in `texts` is one of the `allowed` moves (check and mate marks ignored).
pub fn all_allowed(texts: &[&str], allowed: &[String]) -> bool {
    let known: HashSet<&str> = allowed.iter().map(|san| bare(san)).collect();
    texts
        .iter()
        .flat_map(|text| tokens(text))
        .all(|token| spellings(token).iter().any(|spelling| known.contains(spelling.as_str())))
}

/// The engine-style spellings a token can stand for: no check marks, `0` read as `O` for castling, and
/// a lowercase piece letter read as the uppercase piece. A lowercase `b` may also be a pawn on the b file.
fn spellings(token: &str) -> Vec<String> {
    let plain = bare(token).replace('0', "O");
    match plain.chars().next() {
        Some(first @ ('k' | 'q' | 'r' | 'b' | 'n')) => {
            let piece = format!("{}{}", first.to_ascii_uppercase(), &plain[1..]);
            vec![piece, plain]
        }
        _ => vec![plain],
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn moves(list: &[&str]) -> Vec<String> {
        list.iter().map(|s| s.to_string()).collect()
    }

    #[test]
    fn accepts_provided_moves_with_check_and_castling_marks() {
        let allowed = moves(&["Bxf6", "Qxf6#", "O-O", "e8=Q+", "Nd5"]);
        assert!(all_allowed(&["You played Bxf6, then Qxf6# came."], &allowed));
        assert!(all_allowed(&["Castle with O-O or push e8=Q+ later."], &allowed));
    }

    #[test]
    fn rejects_an_invented_move() {
        let allowed = moves(&["Bxf6", "Qxf6", "Nd5"]);
        assert!(!all_allowed(&["Try Rxh7 instead."], &allowed));
        assert!(!all_allowed(&["Bxf6 and then Qh5 wins."], &allowed));
    }

    #[test]
    fn castling_with_zeros_is_recognised() {
        assert!(all_allowed(&["Castle with 0-0 now."], &moves(&["O-O"])));
        assert!(all_allowed(&["Long castle 0-0-0 is fine."], &moves(&["O-O-O"])));
        assert!(!all_allowed(&["Try 0-0 here."], &moves(&["O-O-O"])));
    }

    #[test]
    fn lowercase_piece_moves_are_normalised_before_comparing() {
        assert!(all_allowed(&["Try nf3 or qxf7."], &moves(&["Nf3", "Qxf7+"])));
        assert!(!all_allowed(&["Try nf3."], &moves(&["Nd2"])));
        assert!(!all_allowed(&["Try qxf7."], &moves(&["Qxf6"])));
    }

    #[test]
    fn pawn_moves_stay_pawn_moves() {
        assert_eq!(tokens("Play exd5 and bxc3."), vec!["exd5", "bxc3"]);
        assert!(all_allowed(&["Play exd5."], &moves(&["exd5"])));
        assert!(all_allowed(&["Play bxf6 now."], &moves(&["bxf6"])));
        assert!(!all_allowed(&["Play exd5."], &moves(&["Ed5"])));
    }

    #[test]
    fn plain_words_are_not_moves() {
        assert_eq!(tokens("a bad bishop on the b file"), Vec::<&str>::new());
    }
}
