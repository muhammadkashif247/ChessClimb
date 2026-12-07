//! Self-requeue for the analysis jobs. The jobs table allows one active row per kind and user, so a
//! running job must end before it can queue its own continuation.
use anyhow::Result;
use serde_json::Value;
use sqlx::PgPool;
use uuid::Uuid;

use crate::jobs;

/// The `game_ids` a continuation job carries, or None for a fresh job.
pub async fn queued_ids(db: &PgPool, job_id: i64) -> Result<Option<Vec<Uuid>>> {
    let payload = sqlx::query_scalar::<_, Value>("select payload from jobs where id = $1")
        .bind(job_id)
        .fetch_optional(db)
        .await?;
    let ids = payload.and_then(|p| {
        p.get("game_ids")?
            .as_array()
            .map(|ids| ids.iter().filter_map(|v| v.as_str()?.parse().ok()).collect())
    });
    Ok(ids)
}

/// Ends the running job `job_id` and queues `kind` for `user_id` with `payload`.
pub async fn replace(db: &PgPool, job_id: i64, kind: &str, user_id: Uuid, payload: Value) -> Result<()> {
    jobs::complete(db, job_id).await?;
    sqlx::query("insert into jobs (kind, user_id, priority, payload) values ($1, $2, $3, $4) on conflict do nothing")
        .bind(kind)
        .bind(user_id)
        .bind(jobs::priority(kind))
        .bind(payload)
        .execute(db)
        .await?;
    Ok(())
}
