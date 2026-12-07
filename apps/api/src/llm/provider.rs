//! The provider chain (Groq models, then OpenRouter models) and the in-memory "model is down" marks.
use std::{
    collections::HashMap,
    sync::{Arc, Mutex},
    time::{Duration, Instant},
};

use crate::config::Config;

/// How long a model is skipped after a 429, 5xx or failed call.
const DOWN_FOR: Duration = Duration::from_secs(60);

/// One chat model behind one OpenAI-compatible endpoint.
#[derive(Debug, Clone, PartialEq)]
pub struct Model {
    pub id: String,
    pub base_url: String,
    pub api_key: String,
}

/// Every Groq model, then every OpenRouter model. A provider with an empty key is skipped.
pub fn chain(cfg: &Config) -> Vec<Model> {
    let mut out = Vec::new();
    for (key, base, models) in [
        (&cfg.groq_api_key, &cfg.llm_base_url_groq, &cfg.groq_models),
        (&cfg.openrouter_api_key, &cfg.llm_base_url_openrouter, &cfg.openrouter_models),
    ] {
        if key.is_empty() {
            continue;
        }
        out.extend(models.iter().map(|id| Model {
            id: id.clone(),
            base_url: base.clone(),
            api_key: key.clone(),
        }));
    }
    out
}

/// Model id → the instant it may be tried again. Shared by clones of the client.
#[derive(Debug, Clone, Default)]
pub struct Downs(Arc<Mutex<HashMap<String, Instant>>>);

impl Downs {
    pub fn mark(&self, model: &str) {
        self.0.lock().expect("down marks lock").insert(model.to_string(), Instant::now() + DOWN_FOR);
    }

    pub fn is_up(&self, model: &str) -> bool {
        match self.0.lock().expect("down marks lock").get(model) {
            Some(until) => Instant::now() >= *until,
            None => true,
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn cfg(groq_key: &str, or_key: &str) -> Config {
        let mut cfg = Config::from_lookup(|k| (k == "DATABASE_URL").then(|| "postgres://x".to_string())).unwrap();
        cfg.groq_api_key = groq_key.into();
        cfg.openrouter_api_key = or_key.into();
        cfg.openrouter_models = vec!["or/free".into()];
        cfg
    }

    #[test]
    fn groq_models_come_first_and_empty_keys_are_skipped() {
        let both: Vec<String> = chain(&cfg("g", "o")).into_iter().map(|m| m.id).collect();
        assert_eq!(both, vec!["openai/gpt-oss-20b", "openai/gpt-oss-120b", "or/free"]);
        let only_or: Vec<String> = chain(&cfg("", "o")).into_iter().map(|m| m.id).collect();
        assert_eq!(only_or, vec!["or/free"]);
        assert!(chain(&cfg("", "")).is_empty());
    }

    #[test]
    fn a_marked_model_is_down_until_its_time() {
        let downs = Downs::default();
        assert!(downs.is_up("m"));
        downs.mark("m");
        assert!(!downs.is_up("m"));
        assert!(downs.clone().is_up("other"));
    }
}
