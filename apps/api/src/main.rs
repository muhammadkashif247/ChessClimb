use std::net::SocketAddr;

use anyhow::Result;
use api::{config::Config, db, jobs, routes, state::AppState};
use tokio::net::TcpListener;
use tracing_subscriber::EnvFilter;

#[tokio::main]
async fn main() -> Result<()> {
    tracing_subscriber::fmt()
        .with_env_filter(EnvFilter::try_from_default_env().unwrap_or_else(|_| "info".into()))
        .init();

    let cfg = Config::from_env()?;
    let pool = db::connect(&cfg.database_url).await?;
    db::migrate(&pool).await?;
    jobs::recover_stale(&pool).await?;

    let bind_addr = cfg.bind_addr.clone();
    let workers = cfg.engine_pool_size + 1;
    let state = AppState::new(pool, cfg);
    if std::env::args().nth(1).as_deref() == Some("generate-lessons") {
        return api::lessons::generate::generate_missing(&state).await;
    }
    jobs::spawn_workers(state.clone(), workers);
    jobs::scheduler::spawn(state.clone());

    let app = routes::router(state);
    let listener = TcpListener::bind(&bind_addr).await?;
    tracing::info!(%bind_addr, "api listening");
    axum::serve(listener, app.into_make_service_with_connect_info::<SocketAddr>()).await?;
    Ok(())
}
