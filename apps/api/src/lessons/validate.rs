//! The server's checks on a lesson the browser wants to save (spec 09): every FEN parses, the first
//! solution move of each quiz item is legal, sections and quiz are capped, and every string is short.
use crate::analysis::san::{from_fen, parse_move};

use super::draft::LessonDraft;

pub const MAX_SECTIONS: usize = 8;
pub const MAX_QUIZ: usize = 8;
/// Longest string (in characters) any field of a lesson may hold.
pub const MAX_TEXT: usize = 2000;

/// Checks a lesson before it is stored. The message names the first problem found.
pub fn check(draft: &LessonDraft, model: &str) -> Result<(), String> {
    if draft.sections.len() > MAX_SECTIONS {
        return Err(format!("at most {MAX_SECTIONS} sections"));
    }
    if draft.quiz.len() > MAX_QUIZ {
        return Err(format!("at most {MAX_QUIZ} quiz items"));
    }
    let mut texts: Vec<&str> = vec![&draft.title, &draft.summary, model];
    for section in &draft.sections {
        texts.extend([section.heading.as_str(), section.body_md.as_str()]);
        if let Some(fen) = &section.fen {
            fen_ok(fen)?;
            texts.push(fen);
        }
    }
    for item in &draft.quiz {
        fen_ok(&item.fen)?;
        let first = item.solution_uci.first().ok_or("each quiz item needs a solution")?;
        let pos = from_fen(&item.fen).map_err(|_| "a quiz FEN does not parse")?;
        parse_move(&pos, first).map_err(|_| "a quiz solution's first move is not legal")?;
        texts.extend([item.fen.as_str(), item.prompt.as_str(), item.explanation.as_str()]);
        texts.extend(item.solution_uci.iter().map(String::as_str));
    }
    if let Some(long) = texts.iter().find(|t| t.chars().count() > MAX_TEXT) {
        return Err(format!("a string is longer than {MAX_TEXT} characters ({} chars)", long.chars().count()));
    }
    Ok(())
}

fn fen_ok(fen: &str) -> Result<(), String> {
    from_fen(fen).map(|_| ()).map_err(|_| format!("FEN does not parse: {fen}"))
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::lessons::draft::{QuizItem, Section};

    const START: &str = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";
    const MATE: &str = "6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1";

    fn quiz(fen: &str, solution: &str) -> QuizItem {
        QuizItem {
            fen: fen.into(),
            prompt: "What is best?".into(),
            solution_uci: vec![solution.into()],
            explanation: "Because.".into(),
        }
    }

    fn lesson(quiz: Vec<QuizItem>) -> LessonDraft {
        LessonDraft {
            title: "Piece safety".into(),
            summary: "Check what your move hangs.".into(),
            sections: vec![Section {
                heading: "Ask".into(),
                body_md: "Look at attacks.".into(),
                fen: Some(START.into()),
            }],
            quiz,
        }
    }

    #[test]
    fn a_sound_lesson_passes() {
        assert!(check(&lesson(vec![quiz(MATE, "d1d8")]), "model-x").is_ok());
    }

    #[test]
    fn a_bad_fen_fails_in_a_section_or_a_quiz_item() {
        let mut draft = lesson(vec![]);
        draft.sections[0].fen = Some("not a fen".into());
        assert!(check(&draft, "m").unwrap_err().contains("FEN"));
        assert!(check(&lesson(vec![quiz("nope", "d1d8")]), "m").unwrap_err().contains("FEN"));
    }

    #[test]
    fn an_illegal_first_solution_move_fails() {
        let err = check(&lesson(vec![quiz(MATE, "e2e4")]), "m").unwrap_err();
        assert!(err.contains("not legal"), "{err}");
    }

    #[test]
    fn a_quiz_item_needs_a_solution() {
        let mut item = quiz(MATE, "d1d8");
        item.solution_uci.clear();
        assert!(check(&lesson(vec![item]), "m").unwrap_err().contains("solution"));
    }

    #[test]
    fn sections_and_quiz_are_capped_at_eight() {
        let mut draft = lesson(vec![]);
        draft.sections = (0..9).map(|_| draft.sections[0].clone()).collect();
        assert!(check(&draft, "m").unwrap_err().contains("sections"));
        let many = lesson((0..9).map(|_| quiz(MATE, "d1d8")).collect());
        assert!(check(&many, "m").unwrap_err().contains("quiz"));
    }

    #[test]
    fn strings_are_capped_at_two_thousand_characters() {
        let mut draft = lesson(vec![]);
        draft.summary = "x".repeat(MAX_TEXT);
        assert!(check(&draft, "m").is_ok(), "exactly the cap is fine");
        draft.summary = "x".repeat(MAX_TEXT + 1);
        assert!(check(&draft, "m").unwrap_err().contains("longer"));
    }
}
