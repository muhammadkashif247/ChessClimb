//! Calls the provider chain: a budget check per HTTP call, a 30 s timeout, down-marks, and one
//! JSON-repair retry per model.
use std::time::Duration;

use serde::{de::DeserializeOwned, Serialize};
use serde_json::{json, Value};
use sqlx::PgPool;
use tracing::warn;

use super::{
    provider::{chain, Downs, Model},
    usage,
};
use crate::config::Config;

const TIMEOUT: Duration = Duration::from_secs(30);
const REPAIR_NOTE: &str = "Return only valid JSON.";

/// Why an LLM call produced no answer. `Budget` and `Db` stop the whole chain; `Unavailable` means
/// every model failed or was down.
#[derive(Debug, thiserror::Error)]
pub enum LlmError {
    #[error("the daily LLM budget is used up")]
    Budget,
    #[error("no LLM provider answered")]
    Unavailable,
    #[error(transparent)]
    Db(#[from] sqlx::Error),
}

/// One chat message in the OpenAI format.
#[derive(Debug, Clone, Serialize)]
pub struct Message {
    pub role: &'static str,
    pub content: String,
}

impl Message {
    pub fn new(role: &'static str, content: impl Into<String>) -> Self {
        Self { role, content: content.into() }
    }
}

/// Cheap to clone: the HTTP client, the model chain and the down-marks are shared.
#[derive(Clone)]
pub struct LlmClient {
    db: PgPool,
    http: reqwest::Client,
    models: Vec<Model>,
    downs: Downs,
    budget: i64,
}

impl LlmClient {
    pub fn new(db: PgPool, cfg: &Config) -> Self {
        let http = reqwest::Client::builder().timeout(TIMEOUT).build().expect("http client");
        Self {
            db,
            http,
            models: chain(cfg),
            downs: Downs::default(),
            budget: cfg.llm_daily_budget,
        }
    }

    /// A JSON answer that matches `schema` (`name` is the schema name). Each model gets two tries:
    /// the second adds "Return only valid JSON." Returns the value and the model id that answered.
    pub async fn json<T: DeserializeOwned>(
        &self,
        name: &str,
        schema: Value,
        system: &str,
        user: &str,
        max_tokens: u32,
    ) -> Result<(T, String), LlmError> {
        let format = json!({"type": "json_schema", "json_schema": {"name": name, "strict": true, "schema": schema}});
        let base = vec![Message::new("system", system), Message::new("user", user)];
        for model in self.up_models() {
            let mut msgs = base.clone();
            for attempt in 0..2 {
                let text = match self.post(&model, &msgs, Some(&format), max_tokens).await {
                    Ok(text) => text,
                    Err(LlmError::Unavailable) => {
                        self.downs.mark(&model.id);
                        break;
                    }
                    Err(err) => return Err(err),
                };
                match parse_json::<T>(&text) {
                    Some(value) => return Ok((value, model.id)),
                    None => {
                        warn!(model = %model.id, attempt, "llm returned invalid JSON");
                        msgs.push(Message::new("user", REPAIR_NOTE));
                    }
                }
            }
        }
        Err(LlmError::Unavailable)
    }

    /// A plain-text answer (no schema), for the coach chat.
    pub async fn text(&self, msgs: &[Message], max_tokens: u32) -> Result<String, LlmError> {
        for model in self.up_models() {
            match self.post(&model, msgs, None, max_tokens).await {
                Ok(text) => return Ok(text.trim().to_string()),
                Err(LlmError::Unavailable) => self.downs.mark(&model.id),
                Err(err) => return Err(err),
            }
        }
        Err(LlmError::Unavailable)
    }

    fn up_models(&self) -> Vec<Model> {
        self.models.iter().filter(|m| self.downs.is_up(&m.id)).cloned().collect()
    }

    /// One HTTP call. Counts against the daily budget first. Any HTTP or parse failure is `Unavailable`.
    async fn post(
        &self,
        model: &Model,
        msgs: &[Message],
        format: Option<&Value>,
        max_tokens: u32,
    ) -> Result<String, LlmError> {
        usage::spend_global(&self.db, self.budget).await?;
        let mut body = json!({"model": model.id, "messages": msgs, "max_tokens": max_tokens, "temperature": 0.3});
        if let Some(format) = format {
            body["response_format"] = format.clone();
        }
        let url = format!("{}/chat/completions", model.base_url);
        let resp = self
            .http
            .post(url)
            .bearer_auth(&model.api_key)
            .json(&body)
            .send()
            .await
            .map_err(|err| failed(&model.id, &err.to_string()))?;
        if !resp.status().is_success() {
            return Err(failed(&model.id, &resp.status().to_string()));
        }
        let value: Value = resp.json().await.map_err(|err| failed(&model.id, &err.to_string()))?;
        value["choices"][0]["message"]["content"]
            .as_str()
            .map(str::to_string)
            .ok_or_else(|| failed(&model.id, "no message content"))
    }
}

fn failed(model: &str, reason: &str) -> LlmError {
    warn!(model, reason, "llm call failed");
    LlmError::Unavailable
}

/// The first JSON object in `text`. Models sometimes wrap it in prose or a code fence.
pub fn parse_json<T: DeserializeOwned>(text: &str) -> Option<T> {
    let start = text.find('{')?;
    let end = text.rfind('}')?;
    if end < start {
        return None;
    }
    serde_json::from_str(&text[start..=end]).ok()
}

#[cfg(test)]
mod tests {
    use serde::Deserialize;

    use super::*;

    #[derive(Debug, Deserialize, PartialEq)]
    struct Pair {
        a: String,
    }

    #[test]
    fn json_is_found_inside_fences_and_prose() {
        let parsed: Option<Pair> = parse_json("Sure!\n```json\n{\"a\": \"x\"}\n```");
        assert_eq!(parsed, Some(Pair { a: "x".into() }));
    }

    #[test]
    fn broken_or_missing_json_is_none() {
        assert_eq!(parse_json::<Pair>("{\"a\": 1"), None);
        assert_eq!(parse_json::<Pair>("no braces"), None);
        assert_eq!(parse_json::<Pair>("{\"b\": \"x\"}"), None);
    }
}
