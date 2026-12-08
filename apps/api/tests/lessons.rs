//! Lessons over HTTP: the list (recommended, generated, completed), the detail with `content` null until
//! saved, and the PUT checks of spec 09 (FEN, legal first solution move, counts, lengths, 64 KB body).
mod common;
#[path = "training/seed.rs"]
mod seed;

use api::lessons::topics;
use axum::http::StatusCode;
use common::{call, env};
use serde_json::{json, Value};

const QUIET: &str = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";
const MATE: &str = "6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1";

/// The first topic of the 400-600 band, and its theme.
fn first_band_topic() -> (String, String) {
    let t = topics::all().iter().find(|t| t.band == "400-600").expect("a 400-600 topic");
    (t.id.clone(), t.theme.clone())
}

fn lesson(first: &str) -> Value {
    json!({
        "title": "Piece safety",
        "summary": "Check what your move hangs.",
        "sections": [{"heading": "Ask", "body_md": "Look at attacks.", "fen": QUIET}],
        "quiz": [{"fen": MATE, "prompt": "Mate in one?", "solution_uci": [first], "explanation": "Rook to the back rank."}]
    })
}

#[tokio::test]
async fn the_list_marks_recommended_generated_and_completed_topics() {
    let t = env("http://unused.invalid").await;
    let user = seed::user(&t.pool, 740_001, Some(488)).await;
    let token = seed::sign_in(&t.pool, user, "lesson-list-token").await;
    let (topic, theme) = first_band_topic();
    sqlx::query("insert into profiles (user_id, all_games, weakness, computed_at) values ($1, '{}', $2, now())")
        .bind(user)
        .bind(json!({"top": [{"key": "piece_safety", "score": 0.9, "evidence": "x"}]}))
        .execute(&t.pool)
        .await
        .unwrap();

    let (status, body) = call(&t.app, "GET", "/v1/lessons", Some(&token), None).await;
    assert_eq!(status, StatusCode::OK, "{body}");
    assert_eq!(body["band"], "400-600");
    let items = body["items"].as_array().unwrap();
    assert!(items.iter().all(|i| i["generated"] == false && i["completed"] == false));
    let recommended: Vec<&Value> = items.iter().filter(|i| i["recommended"] == true).collect();
    assert!(!recommended.is_empty() && recommended.iter().all(|i| i["theme"] == theme.as_str()));
    assert_eq!(items[0]["recommended"], true, "recommended topics come first in the band");

    let (status, _) = call(&t.app, "PUT", &format!("/v1/lessons/{topic}"), Some(&token), Some(json!({"content": lesson("d1d8"), "model": "m"}))).await;
    assert_eq!(status, StatusCode::NO_CONTENT);
    let (_, body) = call(&t.app, "GET", "/v1/lessons", Some(&token), None).await;
    let saved = body["items"].as_array().unwrap().iter().find(|i| i["id"] == topic.as_str()).unwrap();
    assert_eq!(saved["generated"], true);
}

#[tokio::test]
async fn the_detail_has_the_outline_and_null_content_until_saved() {
    let t = env("http://unused.invalid").await;
    let user = seed::user(&t.pool, 740_002, Some(488)).await;
    let other = seed::user(&t.pool, 740_003, Some(488)).await;
    let token = seed::sign_in(&t.pool, user, "lesson-detail-token").await;
    let other_token = seed::sign_in(&t.pool, other, "lesson-other-token").await;
    let (topic, _) = first_band_topic();

    let (status, body) = call(&t.app, "GET", &format!("/v1/lessons/{topic}"), Some(&token), None).await;
    assert_eq!(status, StatusCode::OK, "{body}");
    assert_eq!(body["id"], topic.as_str());
    assert!(body["topic"]["title"].is_string() && body["topic"]["objectives"].is_array());
    assert!(!body["tutorials"].as_array().unwrap().is_empty());
    assert!(body["content"].is_null());

    let (status, _) = call(&t.app, "PUT", &format!("/v1/lessons/{topic}"), Some(&token), Some(json!({"content": lesson("d1d8"), "model": "m"}))).await;
    assert_eq!(status, StatusCode::NO_CONTENT);
    let (_, body) = call(&t.app, "GET", &format!("/v1/lessons/{topic}"), Some(&token), None).await;
    assert_eq!(body["content"]["title"], "Piece safety");

    // Another user's save is theirs alone.
    let (_, body) = call(&t.app, "GET", &format!("/v1/lessons/{topic}"), Some(&other_token), None).await;
    assert!(body["content"].is_null());

    let (status, _) = call(&t.app, "GET", "/v1/lessons/not-a-topic", Some(&token), None).await;
    assert_eq!(status, StatusCode::NOT_FOUND);
}

#[tokio::test]
async fn put_checks_the_lesson_and_upserts_it_per_user() {
    let t = env("http://unused.invalid").await;
    let user = seed::user(&t.pool, 740_004, Some(488)).await;
    let token = seed::sign_in(&t.pool, user, "lesson-put-token").await;
    let (topic, _) = first_band_topic();
    let uri = format!("/v1/lessons/{topic}");
    let put = |body: Value| {
        let app = t.app.clone();
        let uri = uri.clone();
        let token = token.clone();
        async move { call(&app, "PUT", &uri, Some(&token), Some(body)).await }
    };

    // A FEN that does not parse.
    let mut bad_fen = lesson("d1d8");
    bad_fen["sections"][0]["fen"] = json!("not a fen");
    let (status, body) = put(json!({"content": bad_fen, "model": "m"})).await;
    assert_eq!(status, StatusCode::BAD_REQUEST, "{body}");
    assert_eq!(body["error"]["code"], "bad_lesson");

    // The first solution move is not legal in its position.
    let (status, body) = put(json!({"content": lesson("e2e4"), "model": "m"})).await;
    assert_eq!(status, StatusCode::BAD_REQUEST, "{body}");
    assert_eq!(body["error"]["code"], "bad_lesson");

    // Nine sections is over the cap of eight.
    let mut many = lesson("d1d8");
    many["sections"] = json!((0..9).map(|_| json!({"heading": "h", "body_md": "b"})).collect::<Vec<_>>());
    let (status, _) = put(json!({"content": many, "model": "m"})).await;
    assert_eq!(status, StatusCode::BAD_REQUEST);

    // A string of 2001 characters.
    let mut long = lesson("d1d8");
    long["summary"] = json!("x".repeat(2001));
    let (status, _) = put(json!({"content": long, "model": "m"})).await;
    assert_eq!(status, StatusCode::BAD_REQUEST);

    // A body over 64 KB is refused before it is read.
    let mut huge = lesson("d1d8");
    huge["summary"] = json!("y".repeat(70 * 1024));
    let (status, _) = put(json!({"content": huge, "model": "m"})).await;
    assert_eq!(status, StatusCode::PAYLOAD_TOO_LARGE);

    // A valid lesson is stored, and a second save replaces it.
    let (status, body) = put(json!({"content": lesson("d1d8"), "model": "m1"})).await;
    assert_eq!(status, StatusCode::NO_CONTENT, "{body}");
    let mut second = lesson("d1d8");
    second["title"] = json!("Second version");
    let (status, _) = put(json!({"content": second, "model": "m2"})).await;
    assert_eq!(status, StatusCode::NO_CONTENT);
    let rows: Vec<(String, String)> = sqlx::query_as("select content->>'title', model from lessons where user_id = $1")
        .bind(user)
        .fetch_all(&t.pool)
        .await
        .unwrap();
    assert_eq!(rows, vec![("Second version".to_string(), "m2".to_string())], "one row per user and topic");

    // An unknown topic is a 404 and stores nothing.
    let (status, _) = call(&t.app, "PUT", "/v1/lessons/no-such-topic", Some(&token), Some(json!({"content": lesson("d1d8"), "model": "m"}))).await;
    assert_eq!(status, StatusCode::NOT_FOUND);
}

#[tokio::test]
async fn completing_clamps_the_score_to_the_users_quiz() {
    let t = env("http://unused.invalid").await;
    let user = seed::user(&t.pool, 740_005, Some(488)).await;
    let token = seed::sign_in(&t.pool, user, "lesson-complete-token").await;
    let (topic, _) = first_band_topic();
    call(&t.app, "PUT", &format!("/v1/lessons/{topic}"), Some(&token), Some(json!({"content": lesson("d1d8"), "model": "m"}))).await;

    let (status, _) = call(&t.app, "POST", &format!("/v1/lessons/{topic}/complete"), Some(&token), Some(json!({"quiz_score": 5}))).await;
    assert_eq!(status, StatusCode::NO_CONTENT);
    let score: Option<i32> = sqlx::query_scalar("select quiz_score from lesson_progress where user_id = $1 and lesson_id = $2")
        .bind(user)
        .bind(&topic)
        .fetch_one(&t.pool)
        .await
        .unwrap();
    assert_eq!(score, Some(1), "one quiz item, so at most 1 is right");
    let (_, list) = call(&t.app, "GET", "/v1/lessons", Some(&token), None).await;
    let done = list["items"].as_array().unwrap().iter().find(|i| i["id"] == topic.as_str()).unwrap();
    assert_eq!(done["completed"], true);
}
