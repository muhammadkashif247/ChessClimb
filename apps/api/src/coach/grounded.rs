//! One grounded LLM call: cache check, the call, validation, cache store. `None` means "use the template".
use serde::{de::DeserializeOwned, Serialize};
use serde_json::Value;
use tracing::warn;
use uuid::Uuid;

use crate::{
    llm::{cache, usage},
    state::AppState,
};

/// A per-user daily allowance for a model call. Taken only before a call to the model, never for a cached answer.
pub struct Quota {
    pub user: Uuid,
    pub kind: &'static str,
    pub limit: i64,
}

/// What to ask. `name` is both the schema name and the cache kind; `facts` is the JSON the answer must be built from.
pub struct Call<'a> {
    pub name: &'static str,
    pub schema: Value,
    pub system: &'a str,
    pub facts: &'a Value,
    pub max_tokens: u32,
    pub quota: Option<Quota>,
}

/// The validated answer for `call`, from the cache or the LLM. Only valid answers are cached.
/// An exhausted quota gives `None`, the same as a failed call.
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
    if let Some(q) = &call.quota {
        match usage::reserve(&state.db, q.user, q.kind, q.limit).await {
            Ok(Some(_)) => {}
            Ok(None) => return None,
            Err(err) => {
                warn!(kind = call.name, error = %err, "quota check failed, using the template");
                return None;
            }
        }
    }
    let user = format!("Facts: {}", call.facts);
    let (value, model) = match state.llm.json::<T>(call.name, call.schema, call.system, &user, call.max_tokens).await {
        Ok(answer) => answer,
        Err(err) => {
            warn!(kind = call.name, error = %err, "llm unavailable, using the template");
            release(state, call.quota.as_ref()).await;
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

/// Gives back the quota unit when the call it paid for failed.
async fn release(state: &AppState, quota: Option<&Quota>) {
    if let Some(q) = quota {
        if let Err(err) = usage::release(&state.db, q.user, q.kind).await {
            warn!(kind = q.kind, error = %err, "quota release failed");
        }
    }
}
