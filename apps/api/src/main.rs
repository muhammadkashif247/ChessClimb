use anyhow::Result;
use api::{config::Config, db, routes, state::AppState};
use tokio::net::TcpListener;
use tower::Layer;
use tracing_subscriber::EnvFilter;
use vercel_runtime::{axum::VercelLayer, run};

// Vercel builds `--bin api`, so this bin must also serve Vercel: when VERCEL is set, run the Vercel handler.
#[tokio::main]
async fn main() -> Result<()> {
    tracing_subscriber::fmt()
        .with_env_filter(EnvFilter::try_from_default_env().unwrap_or_else(|_| "info".into()))
        .init();

    let cfg = Config::from_env()?;
    let pool = db::connect(&cfg.database_url, cfg.db_max_connections).await?;

    if std::env::var_os("VERCEL").is_some() {
        // Migrations run by hand on Vercel (spec 09), so no migrate and no TCP bind here.
        let app = routes::router(AppState::new(pool, cfg));
        return run(VercelLayer::new().layer(app))
            .await
            .map_err(|e| anyhow::anyhow!(e.to_string()));
    }

    // Local runs migrate on start.
    db::migrate(&pool).await?;

    let bind_addr = cfg.bind_addr.clone();
    let app = routes::router(AppState::new(pool, cfg));
    let listener = TcpListener::bind(&bind_addr).await?;
    tracing::info!(%bind_addr, "api listening");
    axum::serve(listener, app).await?;
    Ok(())
}
