//! Body limits (spec 09): oversized JSON on the small routes is refused with 413 before the handler runs.
mod common;
#[path = "training/seed.rs"]
mod seed;

use axum::http::StatusCode;
use common::{call, env};
use serde_json::{json, Value};

fn padded(bytes: usize) -> Value {
    json!({ "pad": "x".repeat(bytes) })
}

#[tokio::test]
async fn auth_bodies_over_four_kb_are_refused() {
    let t = env("http://unused.invalid").await;
    let (status, _) = call(&t.app, "POST", "/v1/auth/start", None, Some(padded(5 * 1024))).await;
    assert_eq!(status, StatusCode::PAYLOAD_TOO_LARGE);
}

#[tokio::test]
async fn small_routes_refuse_bodies_over_32_kb_but_bulk_accepts_up_to_64_kb() {
    let t = env("http://unused.invalid").await;
    let user = seed::user(&t.pool, 740_001, Some(1000)).await;
    let token = seed::sign_in(&t.pool, user, "body-token").await;

    let (status, _) = call(&t.app, "POST", "/v1/drill/x:1/answer", Some(&token), Some(padded(40 * 1024))).await;
    assert_eq!(status, StatusCode::PAYLOAD_TOO_LARGE);

    // 40 KB is over the small limit but under the bulk one, so the body is read and rejected as a shape.
    let (status, _) = call(&t.app, "POST", "/v1/puzzles/attempts/bulk", Some(&token), Some(padded(40 * 1024))).await;
    assert_ne!(status, StatusCode::PAYLOAD_TOO_LARGE);
}
