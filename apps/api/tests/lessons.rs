//! Lessons: recommendation order, 202 then job then 200, engine checks on quiz items, completion.
//! The engine checks need the local Stockfish.
mod common;

use api::{
    jobs,
    lessons::{
        draft::{LessonDraft, QuizItem},
        quiz,
    },
};
use axum::http::StatusCode;
use common::{
    call,
    llm::{llm_env, on_chat, reply, seed_user, sign_in},
};
use serde_json::json;
use sqlx::PgPool;
use uuid::Uuid;
use wiremock::MockServer;

/// The lesson fixture the mock LLM answers with (the same text the E2E stack serves).
const LESSON_FIXTURE: &str = include_str!("../../../e2e/mock-llm/responses/lesson.json");

async fn set_weakness(pool: &PgPool, uid: Uuid, keys: &[&str]) {
    let top: Vec<_> = keys.iter().map(|k| json!({"key": k, "score": 0.9, "evidence": ""})).collect();
    sqlx::query("insert into profiles (user_id, all_games, weakness, computed_at) values ($1, '{}', $2, now())")
        .bind(uid)
        .bind(json!({"top": top}))
        .execute(pool)
        .await
        .expect("insert profile");
}

#[tokio::test]
async fn recommended_topics_come_first_then_the_next_band() {
    let server = MockServer::start().await;
    let env = llm_env(&server, &[], 100, 30).await;
    let uid = seed_user(&env.pool, 20, Some(500)).await;
    set_weakness(&env.pool, uid, &["piece_safety"]).await;
    let token = sign_in(&env.pool, uid).await;

    let (status, body) = call(&env.app, "GET", "/v1/lessons", Some(&token), None).await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(body["band"], "400-600");
    let items = body["items"].as_array().unwrap();
    assert_eq!(items.len(), 10, "own band plus the next band");
    assert_eq!(items[0]["id"], "400-piece-safety");
    assert_eq!(items[0]["recommended"], true);
    assert!(items[1..5].iter().all(|i| i["recommended"] == false));
    assert!(items[..5].iter().all(|i| i["band"] == "400-600"));
    assert!(items[5..].iter().all(|i| i["band"] == "600-800"));
}

#[tokio::test]
async fn a_lesson_is_generated_by_the_job_and_then_served() {
    let server = MockServer::start().await;
    on_chat(&server, "m1", "\"name\":\"lesson\"", reply(LESSON_FIXTURE), 1).await;
    let env = llm_env(&server, &["m1"], 100, 30).await;
    let uid = seed_user(&env.pool, 21, Some(500)).await;
    let token = sign_in(&env.pool, uid).await;

    let (status, body) = call(&env.app, "GET", "/v1/lessons/400-piece-safety", Some(&token), None).await;
    assert_eq!(status, StatusCode::ACCEPTED);
    assert_eq!(body["status"], "generating");

    assert!(jobs::process_next(&env.state).await.unwrap(), "the generate_lesson job was queued");

    let (status, body) = call(&env.app, "GET", "/v1/lessons/400-piece-safety", Some(&token), None).await;
    assert_eq!(status, StatusCode::OK, "{body}");
    assert_eq!(body["id"], "400-piece-safety");
    assert_eq!(body["sections"].as_array().unwrap().len(), 3);
    assert!(body["quiz"].as_array().unwrap().len() >= 2, "engine-checked quiz items survive");
    assert!(!body["tutorials"].as_array().unwrap().is_empty());
}

#[tokio::test]
async fn the_engine_drops_illegal_bad_and_broken_quiz_items() {
    let server = MockServer::start().await;
    let env = llm_env(&server, &[], 100, 30).await;
    let item = |fen: &str, uci: &str| QuizItem {
        fen: fen.into(),
        prompt: "White to move.".into(),
        solution_uci: vec![uci.into()],
        explanation: "x".into(),
    };
    let draft = LessonDraft {
        title: "t".into(),
        summary: "s".into(),
        sections: vec![],
        quiz: vec![
            item("6k1/5ppp/8/8/8/8/8/3R2K1 w - - 0 1", "a1a8"), // no white piece on a1: illegal
            item("4k3/8/8/8/3q4/8/8/3RK3 w - - 0 1", "d1a1"),   // leaves the queen alive: big loss
            item("4k3/8/8/8/3q4/8/8/3RK3 w - - 0 1", "d1d4"),   // takes the queen: best
            item("not a fen", "d1d4"),                          // unparseable position
        ],
    };
    let kept = quiz::check(&env.state, draft).await.unwrap();
    assert_eq!(kept.quiz.len(), 1, "{:?}", kept.quiz);
    assert_eq!(kept.quiz[0].solution_uci, vec!["d1d4".to_string()]);
}

#[tokio::test]
async fn an_unknown_lesson_is_not_found() {
    let server = MockServer::start().await;
    let env = llm_env(&server, &[], 100, 30).await;
    let uid = seed_user(&env.pool, 22, Some(500)).await;
    let token = sign_in(&env.pool, uid).await;

    let (status, _) = call(&env.app, "GET", "/v1/lessons/999-nothing", Some(&token), None).await;
    assert_eq!(status, StatusCode::NOT_FOUND);
    let (status, _) = call(&env.app, "POST", "/v1/lessons/999-nothing/complete", Some(&token), Some(json!({"quiz_score": 1}))).await;
    assert_eq!(status, StatusCode::NOT_FOUND);
}

#[tokio::test]
async fn completing_a_lesson_marks_it_in_the_list() {
    let server = MockServer::start().await;
    let env = llm_env(&server, &[], 100, 30).await;
    let uid = seed_user(&env.pool, 23, Some(500)).await;
    let token = sign_in(&env.pool, uid).await;

    let (status, _) = call(&env.app, "POST", "/v1/lessons/400-piece-safety/complete", Some(&token), Some(json!({"quiz_score": 3}))).await;
    assert_eq!(status, StatusCode::NO_CONTENT);
    let (status, _) = call(&env.app, "POST", "/v1/lessons/400-piece-safety/complete", Some(&token), Some(json!({"quiz_score": -1}))).await;
    assert_eq!(status, StatusCode::NO_CONTENT);

    let (_, body) = call(&env.app, "GET", "/v1/lessons", Some(&token), None).await;
    let first = &body["items"][0];
    assert_eq!(first["id"], "400-piece-safety");
    assert_eq!(first["completed"], true);
    assert_eq!(body["items"][1]["completed"], false);
}

#[tokio::test]
async fn a_quiz_score_is_clamped_to_the_stored_quiz_length() {
    let server = MockServer::start().await;
    let env = llm_env(&server, &[], 100, 30).await;
    let uid = seed_user(&env.pool, 24, Some(500)).await;
    let token = sign_in(&env.pool, uid).await;
    let item = QuizItem {
        fen: "8/8/8/8/8/8/8/K6k w - - 0 1".into(),
        prompt: "Move".into(),
        solution_uci: vec!["a1a2".into()],
        explanation: String::new(),
    };
    let draft = LessonDraft {
        title: "t".into(),
        summary: "s".into(),
        sections: Vec::new(),
        quiz: vec![item.clone(), item],
    };
    sqlx::query("insert into lessons (id, band, topic, content, model) values ('400-piece-safety', '400-600', 't', $1, 'test')")
        .bind(serde_json::to_value(&draft).unwrap())
        .execute(&env.pool)
        .await
        .expect("insert lesson");

    for (sent, stored) in [(9, 2), (-4, 0)] {
        let (status, _) = call(&env.app, "POST", "/v1/lessons/400-piece-safety/complete", Some(&token), Some(json!({"quiz_score": sent}))).await;
        assert_eq!(status, StatusCode::NO_CONTENT);
        let score: i32 = sqlx::query_scalar("select quiz_score from lesson_progress where user_id = $1")
            .bind(uid)
            .fetch_one(&env.pool)
            .await
            .unwrap();
        assert_eq!(score, stored, "sent {sent}");
    }
}
