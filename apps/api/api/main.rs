//! Vercel entry point (spec 09): one catch-all function serving the same router as `cargo run --bin api`.
//! Migrations do not run here; use `cargo run --bin migrate`.
use api::{config::Config, db, routes, state::AppState};
use tower::Layer;
use vercel_runtime::{axum::VercelLayer, run};

#[tokio::main]
async fn main() -> Result<(), vercel_runtime::Error> {
    tracing_subscriber::fmt()
        .with_env_filter(tracing_subscriber::EnvFilter::try_from_default_env().unwrap_or_else(|_| "info".into()))
        .without_time()
        .init();

    let cfg = Config::from_env()?;
    let pool = db::connect(&cfg.database_url, cfg.db_max_connections).await?;
    let app = routes::router(AppState::new(pool, cfg));
    run(VercelLayer::new().layer(app)).await
}
