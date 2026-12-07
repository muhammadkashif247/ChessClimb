//! Housekeeping, run every 6 h by the scheduler: expired sessions and verification codes, engine
//! cache rows older than 30 days, and LLM usage counters older than 30 days.
use anyhow::Result;
use sqlx::PgPool;

/// Deletes the rows no request can use any more.
pub async fn run(db: &PgPool) -> Result<()> {
    sqlx::query("delete from sessions where expires_at < now()").execute(db).await?;
    sqlx::query("delete from verifications where expires_at < now()").execute(db).await?;
    sqlx::query("delete from engine_cache where created_at < now() - interval '30 days'").execute(db).await?;
    sqlx::query("delete from llm_usage where day < current_date - 30").execute(db).await?;
    Ok(())
}
