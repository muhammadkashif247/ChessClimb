#![allow(dead_code)]

use api::{config::Config, db, routes, state::AppState};
use axum::{
    body::Body,
    http::{Request, StatusCode},
    Router,
};
use http_body_util::BodyExt;
use serde_json::Value;
use sqlx::PgPool;
use testcontainers::{runners::AsyncRunner, ContainerAsync, ImageExt};
use testcontainers_modules::postgres::Postgres;
use tower::ServiceExt;

pub mod chesscom;
pub mod llm;

/// A throwaway Postgres 16 container with migrations applied, plus the API router.
/// The container is stopped when this value is dropped.
pub struct TestEnv {
    pub pool: PgPool,
    pub state: AppState,
    pub app: Router,
    _pg: ContainerAsync<Postgres>,
}

pub async fn env(chesscom_base_url: &str) -> TestEnv {
    env_with(chesscom_base_url, |_| {}).await
}

/// `env`, with a chance to change the config first (for example the LLM endpoints).
pub async fn env_with(chesscom_base_url: &str, tweak: impl FnOnce(&mut Config)) -> TestEnv {
    let pg = Postgres::default()
        .with_tag("16-alpine")
        .start()
        .await
        .expect("start postgres container (is Docker running?)");
    let port = pg.get_host_port_ipv4(5432).await.expect("mapped postgres port");
    let url = format!("postgres://postgres:postgres@127.0.0.1:{port}/postgres");
    let pool = db::connect(&url).await.expect("connect to test postgres");
    db::migrate(&pool).await.expect("apply migrations");
    let mut cfg = Config {
        app_env: "test".into(),
        bind_addr: "127.0.0.1:0".into(),
        database_url: url,
        chesscom_base_url: chesscom_base_url.into(),
        chesscom_user_agent: "ChessClimb-tests".into(),
        stockfish_path: "stockfish".into(),
        engine_pool_size: 1,
        analysis_depth: 6,
        background_depth: 6,
        auth_dev_bypass: false,
        sync_interval_hours: 6,
        llm_base_url_groq: "http://127.0.0.1:9/v1".into(),
        llm_base_url_openrouter: "http://127.0.0.1:9/v1".into(),
        groq_api_key: String::new(),
        openrouter_api_key: String::new(),
        groq_models: Vec::new(),
        openrouter_models: Vec::new(),
        llm_daily_budget: 800,
        coach_daily_limit: 30,
    };
    tweak(&mut cfg);
    let state = AppState::new(pool.clone(), cfg);
    let app = routes::router(state.clone());
    TestEnv {
        pool,
        state,
        app,
        _pg: pg,
    }
}

/// Sends one request through the router. Returns the status and the JSON body (Null if empty).
pub async fn call(app: &Router, method: &str, uri: &str, token: Option<&str>, body: Option<Value>) -> (StatusCode, Value) {
    let mut builder = Request::builder().method(method).uri(uri).header("content-type", "application/json");
    if let Some(token) = token {
        builder = builder.header("authorization", format!("Bearer {token}"));
    }
    let body = body.map_or_else(Body::empty, |b| Body::from(b.to_string()));
    let resp = app
        .clone()
        .oneshot(builder.body(body).expect("request"))
        .await
        .expect("router is infallible");
    let status = resp.status();
    let bytes = resp.into_body().collect().await.expect("read body").to_bytes();
    let json = if bytes.is_empty() {
        Value::Null
    } else {
        serde_json::from_slice(&bytes).unwrap_or(Value::Null)
    };
    (status, json)
}
