//! Coach endpoints against a wiremock LLM: explain (AI, cache, template, ownership) and chat (limit,
//! unavailable, engine facts for a FEN). Chat FEN tests need the local Stockfish.
mod common;

use axum::http::StatusCode;
use common::{
    call, env_with,
    llm::{explanation_json, llm_env, on_chat, reply, seed_game, seed_user, sign_in},
};
use serde_json::json;
use wiremock::{matchers::{method, path}, Mock, MockServer, ResponseTemplate};

const START: &str = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";

#[tokio::test]
async fn explain_is_written_by_the_llm_then_served_from_cache() {
    let server = MockServer::start().await;
    // The mock expects exactly one call: the second request must come from the cache.
    on_chat(&server, "m1", "move_explanation", reply(&explanation_json("You played Qh5. Nf3 was better.")), 1).await;
    let env = llm_env(&server, &["m1"], 100, 30).await;
    let uid = seed_user(&env.pool, 1, Some(500)).await;
    let token = sign_in(&env.pool, uid).await;
    let game = seed_game(&env.pool, uid).await;
    let uri = format!("/v1/games/{game}/explain/2");

    let (status, body) = call(&env.app, "POST", &uri, Some(&token), None).await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(body["source"], "ai");
    assert_eq!(body["explanation"]["summary"], "You played Qh5. Nf3 was better.");

    let (status, body) = call(&env.app, "POST", &uri, Some(&token), None).await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(body["source"], "ai");
}

#[tokio::test]
async fn an_invented_move_is_replaced_by_the_template() {
    let server = MockServer::start().await;
    on_chat(&server, "m1", "move_explanation", reply(&explanation_json("Try Rxh7 instead of Qh5.")), 1).await;
    let env = llm_env(&server, &["m1"], 100, 30).await;
    let uid = seed_user(&env.pool, 2, Some(500)).await;
    let token = sign_in(&env.pool, uid).await;
    let game = seed_game(&env.pool, uid).await;

    let uri = format!("/v1/games/{game}/explain/2");
    let (status, body) = call(&env.app, "POST", &uri, Some(&token), None).await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(body["source"], "template");
    assert!(body["explanation"]["summary"].as_str().unwrap().contains("Qh5"));
}

#[tokio::test]
async fn another_users_game_is_not_found() {
    let server = MockServer::start().await;
    let env = llm_env(&server, &[], 100, 30).await;
    let owner = seed_user(&env.pool, 3, Some(500)).await;
    let other = seed_user(&env.pool, 4, Some(500)).await;
    let other_token = sign_in(&env.pool, other).await;
    let game = seed_game(&env.pool, owner).await;

    let uri = format!("/v1/games/{game}/explain/2");
    let (status, body) = call(&env.app, "POST", &uri, Some(&other_token), None).await;
    assert_eq!(status, StatusCode::NOT_FOUND);
    assert_eq!(body["error"]["code"], "not_found");
}

#[tokio::test]
async fn a_ply_without_analysis_is_not_found() {
    let server = MockServer::start().await;
    let env = llm_env(&server, &[], 100, 30).await;
    let uid = seed_user(&env.pool, 5, Some(500)).await;
    let token = sign_in(&env.pool, uid).await;
    let game = seed_game(&env.pool, uid).await;

    let uri = format!("/v1/games/{game}/explain/3");
    let (status, _) = call(&env.app, "POST", &uri, Some(&token), None).await;
    assert_eq!(status, StatusCode::NOT_FOUND);
}

/// Any chat call (the coach system prompt is the only thing the body must contain).
async fn any_chat(server: &MockServer, status: u16, text: &str, calls: u64) {
    let response = if status == 200 { reply(text) } else { ResponseTemplate::new(status) };
    Mock::given(method("POST"))
        .and(path("/v1/chat/completions"))
        .respond_with(response)
        .expect(calls)
        .mount(server)
        .await;
}

#[tokio::test]
async fn chat_answers_once_then_the_daily_limit_applies() {
    let server = MockServer::start().await;
    any_chat(&server, 200, "Coach reply: hi", 1).await;
    let env = llm_env(&server, &["m1"], 100, 1).await;
    let uid = seed_user(&env.pool, 6, Some(500)).await;
    let token = sign_in(&env.pool, uid).await;

    let (status, body) = call(&env.app, "POST", "/v1/coach/messages", Some(&token), Some(json!({"content": "hi"}))).await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(body["reply"], "Coach reply: hi");
    assert_eq!(body["remaining_today"], 0);

    let (status, body) = call(&env.app, "POST", "/v1/coach/messages", Some(&token), Some(json!({"content": "again"}))).await;
    assert_eq!(status, StatusCode::TOO_MANY_REQUESTS);
    assert_eq!(body["error"]["code"], "coach_limit");

    let (status, body) = call(&env.app, "GET", "/v1/coach/messages", Some(&token), None).await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(body["items"].as_array().unwrap().len(), 2);
    assert_eq!(body["items"][0]["role"], "user");
    assert_eq!(body["items"][1]["role"], "assistant");
    assert_eq!(body["remaining_today"], 0);
}

#[tokio::test]
async fn when_every_provider_fails_the_chat_is_unavailable_and_nothing_is_stored() {
    let server = MockServer::start().await;
    any_chat(&server, 500, "", 2).await;
    let env = llm_env(&server, &["m1", "m2"], 100, 30).await;
    let uid = seed_user(&env.pool, 7, Some(500)).await;
    let token = sign_in(&env.pool, uid).await;

    let (status, body) = call(&env.app, "POST", "/v1/coach/messages", Some(&token), Some(json!({"content": "hi"}))).await;
    assert_eq!(status, StatusCode::SERVICE_UNAVAILABLE);
    assert_eq!(body["error"]["code"], "coach_unavailable");

    let (_, body) = call(&env.app, "GET", "/v1/coach/messages", Some(&token), None).await;
    assert_eq!(body["items"].as_array().unwrap().len(), 0);
}

#[tokio::test]
async fn a_fen_adds_engine_facts_and_a_bad_fen_is_rejected() {
    let server = MockServer::start().await;
    any_chat(&server, 200, "Coach reply: start", 1).await;
    let env = llm_env(&server, &["m1"], 100, 30).await;
    let uid = seed_user(&env.pool, 8, Some(500)).await;
    let token = sign_in(&env.pool, uid).await;

    let (status, body) = call(
        &env.app,
        "POST",
        "/v1/coach/messages",
        Some(&token),
        Some(json!({"content": "what now?", "fen": START})),
    )
    .await;
    assert_eq!(status, StatusCode::OK, "{body}");

    let (status, body) = call(
        &env.app,
        "POST",
        "/v1/coach/messages",
        Some(&token),
        Some(json!({"content": "what now?", "fen": "not a fen"})),
    )
    .await;
    assert_eq!(status, StatusCode::BAD_REQUEST);
    assert_eq!(body["error"]["code"], "invalid_fen");
}

#[tokio::test]
async fn a_chat_fen_survives_a_failing_engine_without_facts() {
    let server = MockServer::start().await;
    any_chat(&server, 200, "Coach reply: no engine", 1).await;
    let base = format!("{}/v1", server.uri());
    let env = env_with("http://127.0.0.1:9", move |cfg| {
        cfg.llm_base_url_groq = base;
        cfg.groq_api_key = "test-key".into();
        cfg.groq_models = vec!["m1".into()];
        cfg.stockfish_path = "/nonexistent/stockfish".into();
    })
    .await;
    let uid = seed_user(&env.pool, 9, Some(500)).await;
    let token = sign_in(&env.pool, uid).await;

    let (status, body) = call(
        &env.app,
        "POST",
        "/v1/coach/messages",
        Some(&token),
        Some(json!({"content": "what now?", "fen": START})),
    )
    .await;
    assert_eq!(status, StatusCode::OK, "{body}");
    assert_eq!(body["reply"], "Coach reply: no engine");
    let sent = server.received_requests().await.unwrap();
    assert!(!String::from_utf8_lossy(&sent[0].body).contains("Position facts"), "no facts without an engine");
}

#[tokio::test]
async fn a_reserved_chat_slot_is_taken_once_and_can_be_given_back() {
    use api::llm::usage;
    let server = MockServer::start().await;
    let env = llm_env(&server, &[], 100, 1).await;
    let uid = seed_user(&env.pool, 25, Some(500)).await;
    let limit = 1;
    // Five concurrent reservations for the last slot: exactly one gets it.
    let mut tasks = Vec::new();
    for _ in 0..5 {
        let pool = env.pool.clone();
        tasks.push(tokio::spawn(async move {
            usage::reserve(&pool, uid, usage::CHAT_KIND, limit).await.unwrap().is_some()
        }));
    }
    let mut taken = 0;
    for task in tasks {
        if task.await.unwrap() {
            taken += 1;
        }
    }
    assert_eq!(taken, 1);
    assert_eq!(usage::reserve(&env.pool, uid, usage::CHAT_KIND, limit).await.unwrap(), None);
    usage::release(&env.pool, uid, usage::CHAT_KIND).await.unwrap();
    assert_eq!(usage::reserve(&env.pool, uid, usage::CHAT_KIND, limit).await.unwrap(), Some(1));
}

#[tokio::test]
async fn cached_explanations_do_not_use_the_daily_explain_allowance() {
    use api::llm::usage;
    let server = MockServer::start().await;
    on_chat(&server, "m1", "move_explanation", reply(&explanation_json("You played Qh5. Nf3 was better.")), 1).await;
    let env = llm_env(&server, &["m1"], 100, 30).await;
    let uid = seed_user(&env.pool, 30, Some(500)).await;
    let token = sign_in(&env.pool, uid).await;
    let game = seed_game(&env.pool, uid).await;
    let uri = format!("/v1/games/{game}/explain/2");

    call(&env.app, "POST", &uri, Some(&token), None).await;
    assert_eq!(usage::read(&env.pool, uid, "explain").await.unwrap(), 1);
    // The second request is served from the cache, so it takes no allowance.
    let (status, body) = call(&env.app, "POST", &uri, Some(&token), None).await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(body["source"], "ai");
    assert_eq!(usage::read(&env.pool, uid, "explain").await.unwrap(), 1);
}

#[tokio::test]
async fn explain_over_the_daily_allowance_gives_the_template_without_calling_the_model() {
    let server = MockServer::start().await;
    on_chat(&server, "m1", "move_explanation", reply(&explanation_json("Should not be used.")), 0).await;
    let env = llm_env(&server, &["m1"], 100, 30).await;
    let uid = seed_user(&env.pool, 31, Some(500)).await;
    let token = sign_in(&env.pool, uid).await;
    let game = seed_game(&env.pool, uid).await;
    sqlx::query(
        "insert into llm_usage (day, user_id, kind, count) values ((now() at time zone 'utc')::date, $1, 'explain', 60)",
    )
    .bind(uid)
    .execute(&env.pool)
    .await
    .unwrap();

    let (status, body) = call(&env.app, "POST", &format!("/v1/games/{game}/explain/2"), Some(&token), None).await;
    assert_eq!(status, StatusCode::OK, "{body}");
    assert_eq!(body["source"], "template");
}

#[tokio::test]
async fn chat_limit_is_checked_before_the_fen_is_read() {
    let server = MockServer::start().await;
    any_chat(&server, 200, "never sent", 0).await;
    let env = llm_env(&server, &["m1"], 100, 0).await;
    let uid = seed_user(&env.pool, 32, Some(500)).await;
    let token = sign_in(&env.pool, uid).await;

    let (status, body) = call(
        &env.app,
        "POST",
        "/v1/coach/messages",
        Some(&token),
        Some(json!({"content": "hi", "fen": "not a fen"})),
    )
    .await;
    assert_eq!(status, StatusCode::TOO_MANY_REQUESTS, "{body}");
    assert_eq!(body["error"]["code"], "coach_limit");
}

#[tokio::test]
async fn a_chat_with_a_bad_fen_gives_its_slot_back() {
    use api::llm::usage;
    let server = MockServer::start().await;
    any_chat(&server, 200, "Coach reply", 1).await;
    let env = llm_env(&server, &["m1"], 100, 1).await;
    let uid = seed_user(&env.pool, 33, Some(500)).await;
    let token = sign_in(&env.pool, uid).await;

    let (status, body) = call(
        &env.app,
        "POST",
        "/v1/coach/messages",
        Some(&token),
        Some(json!({"content": "hi", "fen": "not a fen"})),
    )
    .await;
    assert_eq!(status, StatusCode::BAD_REQUEST, "{body}");
    assert_eq!(usage::read(&env.pool, uid, usage::CHAT_KIND).await.unwrap(), 0);

    let (status, body) = call(&env.app, "POST", "/v1/coach/messages", Some(&token), Some(json!({"content": "hi"}))).await;
    assert_eq!(status, StatusCode::OK, "{body}");
}
