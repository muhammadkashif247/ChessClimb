//! Rule zero for LLM text: every SAN-like token must be a move the engine supplied (spec 03).
use std::{collections::HashSet, sync::OnceLock};

use regex::Regex;

fn pattern() -> &'static Regex {
    static RE: OnceLock<Regex> = OnceLock::new();
    RE.get_or_init(|| Regex::new(r"\b([KQRBN]?[a-h]?[1-8]?x?[a-h][1-8](=[QRBN])?[+#]?|O-O(-O)?)\b").expect("valid regex"))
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
    texts.iter().flat_map(|text| tokens(text)).all(|token| known.contains(bare(token)))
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
    fn plain_words_are_not_moves() {
        assert_eq!(tokens("a bad bishop on the b file"), Vec::<&str>::new());
    }
}
