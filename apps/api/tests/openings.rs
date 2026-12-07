//! Openings over HTTP: the band's repertoire, the line drill with SRS, and deviations in real games.
//! Rows are seeded directly, so no chess.com mock and no engine are needed.
mod common;
#[path = "training/seed.rs"]
mod seed;

use axum::http::StatusCode;
use common::{call, env};
use serde_json::json;

#[tokio::test]
async fn repertoire_drill_and_deviations_for_a_user_in_the_1000_band() {
    let t = env("http://unused.invalid").await;
    let user = seed::user(&t.pool, 730_001, Some(1200)).await;
    let other = seed::user(&t.pool, 730_002, Some(1200)).await;
    let token = seed::sign_in(&t.pool, user, "opening-token").await;
    let other_token = seed::sign_in(&t.pool, other, "opening-other").await;

    // The user plays White and leaves the Giuoco line with Nc3 instead of c3 at ply 6.
    seed::game(
        &t.pool,
        user,
        "white",
        "loss",
        "checkmated",
        &["e2e4", "e7e5", "g1f3", "b8c6", "f1c4", "f8c5", "b1c3"],
        2,
    )
    .await;
    // A game that stays in book has no deviation.
    seed::game(
        &t.pool,
        user,
        "white",
        "win",
        "checkmated",
        &["e2e4", "e7e5", "g1f3", "b8c6", "f1c4", "f8c5", "c2c3"],
        4,
    )
    .await;

    let (status, body) = call(&t.app, "GET", "/v1/openings/repertoire", Some(&token), None).await;
    assert_eq!(status, StatusCode::OK, "{body}");
    assert_eq!(body["band"], "1000-1600");
    assert!(!body["white"].as_array().unwrap().is_empty());
    assert!(body["black_vs_e4"].is_array() && body["black_vs_d4"].is_array() && body["black_vs_other"].is_array());

    let (status, body) = call(&t.app, "GET", "/v1/openings/deviations", Some(&token), None).await;
    assert_eq!(status, StatusCode::OK, "{body}");
    let items = body["items"].as_array().unwrap();
    assert_eq!(items.len(), 1, "{body}");
    assert_eq!(items[0]["ply"], 6);
    assert_eq!(items[0]["played_san"], "Nc3");
    assert_eq!(items[0]["expected_san"], json!(["c3"]));
    let (_, body) = call(&t.app, "GET", "/v1/openings/deviations", Some(&other_token), None).await;
    assert_eq!(body["items"], json!([]));

    let (status, first) = call(&t.app, "GET", "/v1/openings/drill", Some(&token), None).await;
    assert_eq!(status, StatusCode::OK, "{first}");
    let line_id = first["line_id"].as_str().unwrap().to_string();
    assert!(line_id.starts_with("1000-1600:"), "{line_id}");
    assert!(matches!(first["side"].as_str(), Some("white" | "black")));
    assert!(!first["moves_san"].as_array().unwrap().is_empty());

    let answer = format!("/v1/openings/drill/{line_id}");
    let (status, body) = call(&t.app, "POST", &answer, Some(&token), Some(json!({"passed": true}))).await;
    assert_eq!(status, StatusCode::OK, "{body}");
    assert!(body["next_due_at"].is_string(), "a pass schedules the next review");

    // Passed and not yet due, so the drill moves on to a line never drilled.
    let (_, next) = call(&t.app, "GET", "/v1/openings/drill", Some(&token), None).await;
    assert_ne!(next["line_id"].as_str(), Some(line_id.as_str()));

    // Two days later the passed line is due again and comes first.
    let (status, _) = call(&t.app, "POST", "/v1/__test/time-travel", Some(&token), Some(json!({"days": 2}))).await;
    assert_eq!(status, StatusCode::NO_CONTENT);
    let (_, due) = call(&t.app, "GET", "/v1/openings/drill", Some(&token), None).await;
    assert_eq!(due["line_id"].as_str(), Some(line_id.as_str()));

    let (status, body) = call(&t.app, "POST", "/v1/openings/drill/400-1000:nope:0", Some(&token), Some(json!({"passed": true}))).await;
    assert_eq!(status, StatusCode::NOT_FOUND, "{body}");
}
