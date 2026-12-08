use anyhow::{Context, Result};
use api::db;

/// Runs the embedded migrations against `DATABASE_URL` and prints the versions applied by this run.
#[tokio::main]
async fn main() -> Result<()> {
    let url = std::env::var("DATABASE_URL").context("DATABASE_URL is required")?;
    let pool = db::connect(&url, 1).await?;
    let before = applied_versions(&pool).await?;
    sqlx::migrate!("./migrations")
        .run(&pool)
        .await
        .context("run migrations")?;
    let after = applied_versions(&pool).await?;
    let new: Vec<i64> = after.iter().copied().filter(|v| !before.contains(v)).collect();
    println!("applied versions: {after:?}");
    println!("newly applied: {new:?}");
    Ok(())
}

/// Versions recorded in `_sqlx_migrations`; empty before the first run creates that table.
async fn applied_versions(pool: &sqlx::PgPool) -> Result<Vec<i64>> {
    let exists: bool = sqlx::query_scalar("select to_regclass('_sqlx_migrations') is not null")
        .fetch_one(pool)
        .await?;
    if !exists {
        return Ok(Vec::new());
    }
    Ok(sqlx::query_scalar("select version from _sqlx_migrations where success order by version")
        .fetch_all(pool)
        .await?)
}
