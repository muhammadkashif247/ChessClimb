//! The shared-secret guard (spec 09): `X-Api-Secret` on every request except `/healthz` and the cron.
mod common;

use axum::{
    body::Body,
    http::{Request, StatusCode},
};
use common::{call, env_with};
use http_body_util::BodyExt;
use tower::ServiceExt;

async fn get_with(app: &axum::Router, uri: &str, secret: Option<&str>) -> (StatusCode, serde_json::Value) {
    let mut b = Request::builder().method("GET").uri(uri);
    if let Some(s) = secret {
        b = b.header("x-api-secret", s);
    }
    let resp = app.clone().oneshot(b.body(Body::empty()).unwrap()).await.unwrap();
    let status = resp.status();
    let bytes = resp.into_body().collect().await.unwrap().to_bytes();
    (status, serde_json::from_slice(&bytes).unwrap_or(serde_json::Value::Null))
}

#[tokio::test]
async fn missing_or_wrong_secret_is_401_bad_secret() {
    let t = env_with("http://unused.invalid", |c| c.api_shared_secret = "s3cret".into()).await;
    for secret in [None, Some("nope"), Some("s3cre")] {
        let (status, body) = get_with(&t.app, "/v1/sync/status", secret).await;
        assert_eq!(status, StatusCode::UNAUTHORIZED);
        assert_eq!(body["error"]["code"], "bad_secret");
    }
}

#[tokio::test]
async fn right_secret_passes_the_guard() {
    let t = env_with("http://unused.invalid", |c| c.api_shared_secret = "s3cret".into()).await;
    // Past the guard the route answers 401 unauthorized (no session), not bad_secret.
    let (status, body) = get_with(&t.app, "/v1/sync/status", Some("s3cret")).await;
    assert_eq!(status, StatusCode::UNAUTHORIZED);
    assert_eq!(body["error"]["code"], "unauthorized");
}

#[tokio::test]
async fn healthz_and_cron_need_no_secret() {
    let t = env_with("http://unused.invalid", |c| {
        c.api_shared_secret = "s3cret".into();
        c.cron_secret = "cron".into();
    })
    .await;
    let (status, _) = get_with(&t.app, "/healthz", None).await;
    assert_eq!(status, StatusCode::OK);
    // The cron route reaches its own check (401 bad_cron_secret without the bearer), not bad_secret.
    let (status, body) = get_with(&t.app, "/v1/cron/daily", None).await;
    assert_eq!(status, StatusCode::UNAUTHORIZED);
    assert_eq!(body["error"]["code"], "bad_cron_secret");
}

#[tokio::test]
async fn empty_secret_in_dev_passes_everything() {
    let t = env_with("http://unused.invalid", |_| {}).await;
    let (status, body) = call(&t.app, "GET", "/v1/sync/status", None, None).await;
    assert_eq!(status, StatusCode::UNAUTHORIZED);
    assert_eq!(body["error"]["code"], "unauthorized");
}
