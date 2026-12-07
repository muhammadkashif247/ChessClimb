//! Game review: `POST /v1/games/{id}/explain/{ply}`. Facts from the stored analysis, then the LLM,
//! then SAN validation, else the template (spec 03).
use anyhow::Result;
use serde::{Deserialize, Serialize};
use uuid::Uuid;

use super::{
    facts::{self, MoveFacts},
    grounded::{grounded, Call, Quota},
    validate,
};
use crate::{llm::schemas, state::AppState};

/// Model explanations per user per UTC day. Past that, the template is shown. Cached answers do not count.
pub const DAILY_LIMIT: i64 = 60;

/// Contract `explanation`.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct Explanation {
    pub summary: String,
    pub what_went_wrong: String,
    pub better_idea: String,
    pub habit_tip: String,
}

impl Explanation {
    pub fn texts(&self) -> [&str; 4] {
        [&self.summary, &self.what_went_wrong, &self.better_idea, &self.habit_tip]
    }
}

/// The explain endpoint's answer: the text and whether the LLM wrote it.
pub struct Explained {
    pub explanation: Explanation,
    pub source: &'static str,
}

/// `None` when the game is not the user's or the ply is not an analysed move of theirs.
pub async fn explain(state: &AppState, user_id: Uuid, game_id: Uuid, ply: i32) -> Result<Option<Explained>> {
    let Some(facts) = facts::load(&state.db, user_id, game_id, ply).await? else {
        return Ok(None);
    };
    let allowed = facts.allowed();
    let system = format!(
        "You are a friendly chess coach for a {} player. Explain ONLY using the facts given. \
         Do not mention any move that is not in played_san, best_san or pv_san. Use short, simple words. \
         Keep each field to one or two sentences.",
        facts.band
    );
    let json = facts.to_json();
    let call = Call {
        name: "move_explanation",
        schema: schemas::move_explanation(),
        system: &system,
        facts: &json,
        max_tokens: 350,
        quota: Some(Quota { user: user_id, kind: "explain", limit: DAILY_LIMIT }),
    };
    let ai = grounded::<Explanation>(state, call, |e| validate::all_allowed(&e.texts(), &allowed)).await;
    Ok(Some(match ai {
        Some(explanation) => Explained { explanation, source: "ai" },
        None => Explained { explanation: template(&facts), source: "template" },
    }))
}

/// The template used without a valid LLM answer (spec 03).
pub fn template(f: &MoveFacts) -> Explanation {
    Explanation {
        summary: format!(
            "You played {}. That changed the evaluation from {} to {}.",
            f.played_san, f.eval_before, f.eval_after
        ),
        what_went_wrong: format!("The move {} was a {}.", f.played_san, f.label),
        better_idea: format!("Better was {} (line: {}).", f.best_san, f.pv_san.join(" ")),
        habit_tip: "Habit: before moving, ask what your opponent's last move attacks.".into(),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn template_names_the_moves_and_evals() {
        let facts = MoveFacts {
            fen: String::new(),
            board: String::new(),
            side: "white",
            move_number: 8,
            played_san: "e5".into(),
            best_san: "Bxf6".into(),
            pv_san: vec!["Bxf6".into(), "Qxf6".into()],
            eval_before: "+0.4".into(),
            eval_after: "-3.1".into(),
            label: "blunder".into(),
            tags: vec![],
            band: "400-600".into(),
        };
        let text = template(&facts);
        assert!(text.summary.contains("e5") && text.summary.contains("+0.4") && text.summary.contains("-3.1"));
        assert!(text.better_idea.contains("Bxf6 Qxf6"));
        let allowed = facts.allowed();
        assert!(validate::all_allowed(&text.texts(), &allowed));
    }
}
