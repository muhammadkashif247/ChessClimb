use anyhow::{Context, Result};
use sqlx::{postgres::PgPoolOptions, PgPool};

/// Connects with at most `max_connections` (`DB_MAX_CONNECTIONS`; Vercel runs 2 per instance).
pub async fn connect(database_url: &str, max_connections: u32) -> Result<PgPool> {
    PgPoolOptions::new()
        .max_connections(max_connections)
        .connect(database_url)
        .await
        .context("connect to postgres")
}

pub async fn migrate(pool: &PgPool) -> Result<()> {
    sqlx::migrate!("./migrations")
        .run(pool)
        .await
        .context("run migrations")
}
