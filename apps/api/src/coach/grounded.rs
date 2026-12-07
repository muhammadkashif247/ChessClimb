//! One grounded LLM call: cache check, the call, validation, cache store. `None` means "use the template".
use serde::{de::DeserializeOwned, Serialize};
use serde_json::Value;
use tracing::warn;

use crate::{llm::cache, state::AppState};

/// What to ask. `name` is both the schema name and the cache kind; `facts` is the JSON the answer must be built from.
pub struct Call<'a> {
    pub name: &'static str,
    pub schema: Value,
    pub system: &'a str,
    pub facts: &'a Value,
    pub max_tokens: u32,
}

/// The validated answer for `call`, from the cache or the LLM. Only valid answers are cached.
pub async fn grounded<T>(state: &AppState, call: Call<'_>, valid: impl Fn(&T) -> bool) -> Option<T>
where
    T: DeserializeOwned + Serialize,
{
    let key = cache::key(call.name, call.facts);
    let cached = match cache::get(&state.db, &key).await {
        Ok(hit) => hit,
        Err(err) => {
            warn!(kind = call.name, error = %err, "llm cache read failed");
            None
        }
    };
    if let Some(value) = cached.and_then(|hit| serde_json::from_value::<T>(hit).ok()).filter(|v| valid(v)) {
        return Some(value);
    }
    let user = format!("Facts: {}", call.facts);
    let (value, model) = match state.llm.json::<T>(call.name, call.schema, call.system, &user, call.max_tokens).await {
        Ok(answer) => answer,
        Err(err) => {
            warn!(kind = call.name, error = %err, "llm unavailable, using the template");
            return None;
        }
    };
    if !valid(&value) {
        warn!(kind = call.name, model, "llm answer failed validation, using the template");
        return None;
    }
    if let Ok(json) = serde_json::to_value(&value) {
        if let Err(err) = cache::put(&state.db, &key, call.name, &json).await {
            warn!(kind = call.name, error = %err, "llm cache write failed");
        }
    }
    Some(value)
}
