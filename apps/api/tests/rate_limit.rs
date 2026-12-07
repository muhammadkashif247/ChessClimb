//! The per-user limiter on the paced routes: a burst of 10, then 429 `rate_limited`, counted per token.
mod common;

use axum::http::StatusCode;
use common::{call, env};
use serde_json::json;

#[tokio::test]
async fn paced_routes_allow_a_burst_of_ten_per_user_then_answer_429() {
    let t = env("http://unused.invalid").await;
    let body = json!({"option_id": "a", "move_uci": "e2e4"});
    // Unknown tokens still count: the limiter runs before the auth check.
    for _ in 0..10 {
        let (status, _) = call(&t.app, "POST", "/v1/drill/none/answer", Some("token-a"), Some(body.clone())).await;
        assert_ne!(status, StatusCode::TOO_MANY_REQUESTS);
    }
    let (status, body) = call(&t.app, "POST", "/v1/drill/none/answer", Some("token-a"), Some(body.clone())).await;
    assert_eq!(status, StatusCode::TOO_MANY_REQUESTS, "{body}");
    assert_eq!(body["error"]["code"], "rate_limited");

    // Another user has their own allowance.
    let (status, _) = call(&t.app, "POST", "/v1/drill/none/answer", Some("token-b"), Some(json!({"option_id": "a", "move_uci": "e2e4"}))).await;
    assert_ne!(status, StatusCode::TOO_MANY_REQUESTS);
}

#[tokio::test]
async fn bearer_spacing_does_not_split_a_users_allowance() {
    use axum::{body::Body, http::Request};
    use tower::ServiceExt;
    let t = env("http://unused.invalid").await;
    let send = |auth: &'static str| {
        let app = t.app.clone();
        async move {
            let req = Request::builder()
                .method("POST")
                .uri("/v1/drill/none/answer")
                .header("content-type", "application/json")
                .header("authorization", auth)
                .body(Body::from(json!({"option_id": "a", "move_uci": "e2e4"}).to_string()))
                .expect("request");
            app.oneshot(req).await.expect("router is infallible").status()
        }
    };
    // Ten requests with one token written two ways draw from one bucket of 10.
    for i in 0..10 {
        let auth = if i % 2 == 0 { "Bearer tok" } else { "Bearer   tok" };
        assert_ne!(send(auth).await, StatusCode::TOO_MANY_REQUESTS);
    }
    assert_eq!(send("Bearer tok").await, StatusCode::TOO_MANY_REQUESTS);
}
