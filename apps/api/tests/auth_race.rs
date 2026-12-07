mod common;

use axum::http::StatusCode;
use common::{call, env};
use serde_json::{json, Value};
use wiremock::{
    matchers::{method, path},
    Mock, MockServer, ResponseTemplate,
};

fn profile(location: &str) -> ResponseTemplate {
    ResponseTemplate::new(200).set_body_json(json!({
        "player_id": 77, "username": "Racer", "avatar": "https://img.test/r.png", "location": location
    }))
}

/// Two concurrent verifies of one verification id: exactly one signs in, the other gets code_not_found.
#[tokio::test]
async fn concurrent_verifies_consume_the_code_once() {
    let server = MockServer::start().await;
    let t = env(&server.uri()).await;
    let app = &t.app;

    Mock::given(method("GET"))
        .and(path("/pub/player/racer"))
        .respond_with(profile(""))
        .up_to_n_times(1)
        .mount(&server)
        .await;
    let (status, body) = call(app, "POST", "/v1/auth/start", None, Some(json!({"username": "racer"}))).await;
    assert_eq!(status, StatusCode::OK, "{body}");
    let code = body["code"].as_str().unwrap().to_string();
    let verification_id = body["verification_id"].as_str().unwrap().to_string();

    Mock::given(method("GET"))
        .and(path("/pub/player/racer"))
        .respond_with(profile(&format!("Chess climber {code}")))
        .mount(&server)
        .await;

    let verify = json!({"verification_id": verification_id});
    let (a, b) = tokio::join!(
        call(app, "POST", "/v1/auth/verify", None, Some(verify.clone())),
        call(app, "POST", "/v1/auth/verify", None, Some(verify)),
    );

    let winners = [&a, &b].iter().filter(|(status, _)| *status == StatusCode::OK).count();
    assert_eq!(winners, 1, "exactly one verify succeeds: {a:?} / {b:?}");
    let loser: &(StatusCode, Value) = if a.0 == StatusCode::OK { &b } else { &a };
    assert_eq!(loser.0, StatusCode::BAD_REQUEST, "{:?}", loser.1);
    assert_eq!(loser.1["error"]["code"], "code_not_found");

    let sessions: i64 = sqlx::query_scalar("select count(*) from sessions").fetch_one(&t.pool).await.unwrap();
    assert_eq!(sessions, 1, "only the winner gets a session");
    let users: i64 = sqlx::query_scalar("select count(*) from users").fetch_one(&t.pool).await.unwrap();
    assert_eq!(users, 1);
    let used: bool = sqlx::query_scalar("select used from verifications where id::text = $1")
        .bind(&verification_id)
        .fetch_one(&t.pool)
        .await
        .unwrap();
    assert!(used, "the code is consumed");
}
