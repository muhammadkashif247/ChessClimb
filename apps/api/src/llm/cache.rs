//! `llm_cache`: validated answers keyed by sha256(kind + canonical JSON of the facts).
use std::fmt::Write;

use serde_json::Value;
use sha2::{Digest, Sha256};
use sqlx::PgPool;

/// The cache key for `facts` under `kind`. Object keys are sorted, so key order does not matter.
pub fn key(kind: &str, facts: &Value) -> String {
    let digest = Sha256::digest(format!("{kind}{}", canonical(facts)).as_bytes());
    digest.iter().fold(String::with_capacity(64), |mut out, b| {
        let _ = write!(out, "{b:02x}");
        out
    })
}

/// JSON text with sorted object keys and no whitespace.
pub fn canonical(value: &Value) -> String {
    match value {
        Value::Object(map) => {
            let mut entries: Vec<(&String, &Value)> = map.iter().collect();
            entries.sort_by(|a, b| a.0.cmp(b.0));
            let inner: Vec<String> = entries
                .into_iter()
                .map(|(k, v)| format!("{}:{}", Value::String(k.clone()), canonical(v)))
                .collect();
            format!("{{{}}}", inner.join(","))
        }
        Value::Array(items) => {
            let inner: Vec<String> = items.iter().map(canonical).collect();
            format!("[{}]", inner.join(","))
        }
        other => other.to_string(),
    }
}

pub async fn get(db: &PgPool, key: &str) -> Result<Option<Value>, sqlx::Error> {
    sqlx::query_scalar::<_, Value>("select response from llm_cache where key = $1")
        .bind(key)
        .fetch_optional(db)
        .await
}

pub async fn put(db: &PgPool, key: &str, kind: &str, response: &Value) -> Result<(), sqlx::Error> {
    sqlx::query("insert into llm_cache (key, kind, response) values ($1, $2, $3) on conflict (key) do nothing")
        .bind(key)
        .bind(kind)
        .bind(response)
        .execute(db)
        .await?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use serde_json::json;

    use super::*;

    #[test]
    fn key_ignores_object_key_order() {
        let a = json!({"fen": "x", "ply": 3, "tags": ["hung_piece"]});
        let b: Value = serde_json::from_str(r#"{"tags":["hung_piece"],"ply":3,"fen":"x"}"#).unwrap();
        assert_eq!(key("move_explanation", &a), key("move_explanation", &b));
        assert_eq!(canonical(&a), r#"{"fen":"x","ply":3,"tags":["hung_piece"]}"#);
    }

    #[test]
    fn key_changes_with_kind_and_facts() {
        let facts = json!({"ply": 3});
        assert_ne!(key("move_explanation", &facts), key("scenario_debrief", &facts));
        assert_ne!(key("move_explanation", &facts), key("move_explanation", &json!({"ply": 4})));
        assert_eq!(key("lesson", &facts).len(), 64);
    }
}
