use std::net::SocketAddr;

use anyhow::Result;
use api::{config::Config, db, routes, state::AppState};
use tokio::net::TcpListener;
use tracing_subscriber::EnvFilter;

#[tokio::main]
async fn main() -> Result<()> {
    tracing_subscriber::fmt()
        .with_env_filter(EnvFilter::try_from_default_env().unwrap_or_else(|_| "info".into()))
        .init();

    let cfg = Config::from_env()?;
    let pool = db::connect(&cfg.database_url, cfg.db_max_connections).await?;
    // Local runs migrate on start. Vercel runs the migrate binary by hand (spec 09).
    db::migrate(&pool).await?;

    let bind_addr = cfg.bind_addr.clone();
    let app = routes::router(AppState::new(pool, cfg));
    let listener = TcpListener::bind(&bind_addr).await?;
    tracing::info!(%bind_addr, "api listening");
    axum::serve(listener, app.into_make_service_with_connect_info::<SocketAddr>()).await?;
    Ok(())
}
