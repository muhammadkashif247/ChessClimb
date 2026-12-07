//! LLM client against a wiremock provider: model fallback, JSON repair, the daily budget.
mod common;

use api::llm::{cache, LlmError};
use common::llm::{llm_env, on_chat, reply};
use serde::Deserialize;
use serde_json::json;
use wiremock::{matchers::{body_partial_json, body_string_contains, method, path}, Mock, MockServer, ResponseTemplate};

#[derive(Debug, Deserialize, PartialEq)]
struct Pair {
    a: String,
}

const PAIR: &str = r#"{"a": "x"}"#;

async fn ask(state: &api::state::AppState) -> Result<(Pair, String), LlmError> {
    state.llm.json::<Pair>("move_explanation", json!({"type": "object"}), "sys", "Facts: {}", 50).await
}

#[tokio::test]
async fn first_model_rate_limited_falls_back_to_the_second_and_stays_down() {
    let server = MockServer::start().await;
    on_chat(&server, "m1", "move_explanation", ResponseTemplate::new(429), 1).await;
    on_chat(&server, "m2", "move_explanation", reply(PAIR), 2).await;
    let env = llm_env(&server, &["m1", "m2"], 100, 30).await;

    let (pair, model) = ask(&env.state).await.expect("second model answers");
    assert_eq!((pair, model.as_str()), (Pair { a: "x".into() }, "m2"));
    // m1 is marked down for a minute, so the second call goes straight to m2 (m1 expects exactly one call).
    let (_, model) = ask(&env.state).await.expect("second call");
    assert_eq!(model, "m2");
}

#[tokio::test]
async fn invalid_json_is_repaired_once_on_the_same_model() {
    let server = MockServer::start().await;
    Mock::given(method("POST"))
        .and(path("/v1/chat/completions"))
        .and(body_partial_json(json!({"model": "m1"})))
        .respond_with(reply("Here you go: not json"))
        .up_to_n_times(1)
        .mount(&server)
        .await;
    Mock::given(method("POST"))
        .and(path("/v1/chat/completions"))
        .and(body_string_contains("Return only valid JSON."))
        .respond_with(reply(PAIR))
        .expect(1)
        .mount(&server)
        .await;
    let env = llm_env(&server, &["m1"], 100, 30).await;

    let (pair, model) = ask(&env.state).await.expect("repaired answer");
    assert_eq!((pair, model.as_str()), (Pair { a: "x".into() }, "m1"));
}

#[tokio::test]
async fn the_daily_budget_stops_calls_once_used_up() {
    let server = MockServer::start().await;
    on_chat(&server, "m1", "move_explanation", reply(PAIR), 1).await;
    let env = llm_env(&server, &["m1"], 1, 30).await;

    ask(&env.state).await.expect("first call is within budget");
    let err = ask(&env.state).await.expect_err("second call is over budget");
    assert!(matches!(err, LlmError::Budget), "got {err:?}");
}

#[tokio::test]
async fn no_configured_provider_means_unavailable() {
    let server = MockServer::start().await;
    let env = llm_env(&server, &[], 100, 30).await;
    let err = ask(&env.state).await.expect_err("nothing to call");
    assert!(matches!(err, LlmError::Unavailable));
}

#[tokio::test]
async fn cache_round_trips_a_validated_answer() {
    let server = MockServer::start().await;
    let env = llm_env(&server, &["m1"], 100, 30).await;
    let key = cache::key("move_explanation", &json!({"ply": 3}));
    cache::put(&env.pool, &key, "move_explanation", &json!({"a": "x"})).await.unwrap();
    cache::put(&env.pool, &key, "move_explanation", &json!({"a": "other"})).await.unwrap();
    let stored = cache::get(&env.pool, &key).await.unwrap();
    assert_eq!(stored, Some(json!({"a": "x"})), "the first answer wins");
}
