//! Scenario debrief (spec 03, `scenario_debrief`). `scenarios::run::finish` calls `scenario_debrief`
//! once a run ends. It always returns a debrief: the LLM's if valid, else the template.
use serde::{Deserialize, Serialize};
use serde_json::json;
use uuid::Uuid;

use super::{format, grounded::{grounded, Call}, profile, validate};
use crate::{lessons::band::band_for, llm::schemas, state::AppState};

/// Contract `debrief`.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct Debrief {
    pub verdict: String,
    pub key_moment: String,
    pub tip: String,
}

/// A finished scenario run. Evals are from the user's point of view. `result` is `passed` or `failed`.
#[derive(Debug, Clone)]
pub struct DebriefFacts {
    pub user_id: Uuid,
    pub theme: String,
    pub objective: String,
    pub start_cp: Option<i32>,
    pub final_cp: Option<i32>,
    pub final_mate: Option<i32>,
    pub user_moves_san: Vec<String>,
    pub engine_moves_san: Vec<String>,
    pub result: String,
}

pub async fn scenario_debrief(state: &AppState, facts: DebriefFacts) -> Debrief {
    let rating = profile::load(&state.db, facts.user_id).await.ok().and_then(|p| p.rating);
    let band = band_for(rating);
    let final_eval = format::eval(facts.final_cp, facts.final_mate);
    let json = json!({
        "theme": facts.theme,
        "objective": facts.objective,
        "start_eval": format::eval(facts.start_cp, None),
        "final_eval": final_eval,
        "user_moves_san": facts.user_moves_san,
        "engine_moves_san": facts.engine_moves_san,
        "result": facts.result,
        "player_band": band,
    });
    let allowed: Vec<String> = facts.user_moves_san.iter().chain(&facts.engine_moves_san).cloned().collect();
    let system = format!(
        "You are a friendly chess coach for a {band} player. Explain ONLY using the facts given. \
         Do not mention any move that is not in user_moves_san or engine_moves_san. Use short, simple words."
    );
    let call = Call {
        name: "scenario_debrief",
        schema: schemas::scenario_debrief(),
        system: &system,
        facts: &json,
        max_tokens: 250,
        quota: None,
    };
    let ai = grounded::<Debrief>(state, call, |d| {
        validate::all_allowed(&[&d.verdict, &d.key_moment, &d.tip], &allowed)
    })
    .await;
    ai.unwrap_or_else(|| template(&facts))
}

/// The template used without a valid LLM answer.
pub fn template(f: &DebriefFacts) -> Debrief {
    Debrief {
        verdict: format!(
            "The run ended {}. Final evaluation: {}.",
            f.result,
            format::eval(f.final_cp, f.final_mate)
        ),
        key_moment: format!(
            "It started at {} and finished at {}.",
            format::eval(f.start_cp, None),
            format::eval(f.final_cp, f.final_mate)
        ),
        tip: "Before each move, check which of your pieces the last move attacks.".into(),
    }
}
