use std::str::FromStr;

use anyhow::{ensure, Context, Result};
use shakmaty::{san::San, CastlingMode, Chess, Position};

use super::clock::clock_in_comment;

/// Moves in UCI, plus the clock after each ply (None when the comment is absent).
#[derive(Debug, Default, PartialEq)]
pub struct Parsed {
    pub moves_uci: Vec<String>,
    pub clocks: Vec<Option<f64>>,
}

#[derive(Debug, PartialEq)]
enum Token {
    Word(String),
    Comment(String),
}

/// Parses a chess.com PGN: headers are ignored, comments carry `[%clk]`, SAN goes through shakmaty.
pub fn parse(pgn: &str) -> Result<Parsed> {
    let movetext: String = pgn
        .lines()
        .filter(|line| !line.trim_start().starts_with('['))
        .collect::<Vec<_>>()
        .join("\n");
    let mut pos = Chess::default();
    let mut parsed = Parsed::default();
    for token in tokens(&movetext) {
        match token {
            Token::Comment(text) => {
                if let (Some(clock), Some(last)) = (clock_in_comment(&text), parsed.clocks.last_mut()) {
                    *last = Some(clock);
                }
            }
            Token::Word(word) => {
                let Some(san_text) = san_word(&word) else {
                    continue;
                };
                let san = San::from_str(san_text).with_context(|| format!("bad SAN {san_text:?}"))?;
                let mv = san
                    .to_move(&pos)
                    .with_context(|| format!("illegal move {san_text:?}"))?;
                parsed.moves_uci.push(mv.to_uci(CastlingMode::Standard).to_string());
                pos.play_unchecked(mv);
                parsed.clocks.push(None);
            }
        }
    }
    ensure!(!parsed.moves_uci.is_empty(), "pgn has no moves");
    Ok(parsed)
}

/// Splits movetext into words and `{...}` comments, dropping `(...)` variations.
fn tokens(text: &str) -> Vec<Token> {
    let mut out = Vec::new();
    let mut word = String::new();
    let mut chars = text.chars();
    let mut variation_depth = 0usize;
    while let Some(c) = chars.next() {
        if variation_depth > 0 {
            match c {
                '(' => variation_depth += 1,
                ')' => variation_depth -= 1,
                _ => {}
            }
            continue;
        }
        match c {
            '{' => {
                flush(&mut word, &mut out);
                let comment: String = chars.by_ref().take_while(|&c| c != '}').collect();
                out.push(Token::Comment(comment));
            }
            '(' => {
                flush(&mut word, &mut out);
                variation_depth = 1;
            }
            c if c.is_whitespace() => flush(&mut word, &mut out),
            c => word.push(c),
        }
    }
    flush(&mut word, &mut out);
    out
}

fn flush(word: &mut String, out: &mut Vec<Token>) {
    if !word.is_empty() {
        out.push(Token::Word(std::mem::take(word)));
    }
}

/// The SAN in a movetext word, or None for move numbers, results and NAGs.
fn san_word(word: &str) -> Option<&str> {
    if matches!(word, "1-0" | "0-1" | "1/2-1/2" | "*") || word.starts_with('$') {
        return None;
    }
    let san = word.trim_start_matches(|c: char| c.is_ascii_digit() || c == '.');
    (!san.is_empty()).then_some(san)
}

#[cfg(test)]
mod tests {
    use super::*;

    const PGN: &str = "[Event \"Live Chess\"]\n[White \"alice\"]\n[Black \"bob\"]\n\n\
        1. e4 {[%clk 0:09:52.4]} 1... e5 {[%clk 0:09:53]} 2. Nf3 {[%clk 0:09:50.3]} \
        2... Nc6 {[%clk 0:09:51.1]} 3. Bb5 {[%clk 0:09:48.5]} 1-0\n";

    #[test]
    fn parses_moves_and_clocks() {
        let parsed = parse(PGN).unwrap();
        assert_eq!(parsed.moves_uci, vec!["e2e4", "e7e5", "g1f3", "b8c6", "f1b5"]);
        assert_eq!(parsed.clocks[0], Some(592.4));
        assert_eq!(parsed.clocks[4], Some(588.5));
    }

    #[test]
    fn castling_and_checks_convert_to_uci() {
        let pgn = "1. e4 e5 2. Nf3 Nc6 3. Bc4 Bc5 4. O-O Nf6 5. d3 O-O 0-1";
        let parsed = parse(pgn).unwrap();
        assert_eq!(parsed.moves_uci[6], "e1g1");
        assert_eq!(parsed.moves_uci.len(), 10);
    }

    #[test]
    fn rejects_illegal_moves() {
        assert!(parse("1. e5 *").is_err());
    }
}
