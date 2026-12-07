mod dispatch;
pub mod prune;
pub mod scheduler;

use std::time::Duration;

use anyhow::Result;
use chrono::{Duration as ChronoDuration, Utc};
use sqlx::PgPool;
use uuid::Uuid;

use crate::state::AppState;

pub use dispatch::is_known_kind;

pub const MAX_ATTEMPTS: i32 = 5;
const DEFERRED_KINDS_MINUTES: i64 = 10;

#[derive(Debug, Clone, sqlx::FromRow)]
pub struct Job {
    pub id: i64,
    pub kind: String,
    pub user_id: Option<Uuid>,
    pub attempts: i32,
    pub payload: serde_json::Value,
}

/// Queue priority per kind (lower runs first). Spec 01.
pub fn priority(kind: &str) -> i32 {
    match kind {
        "sync_full" | "sync_incremental" => 10,
        "compute_stats" => 20,
        "analyze_latest" => 30,
        "refresh_goals" => 40,
        "generate_lesson" => 50,
        "analyze_background" => 200,
        _ => 100,
    }
}

/// Queues a job for `user_id`. Returns `false` when an identical job is already queued or running
/// (the partial unique index `jobs_one_active` rejects it).
pub async fn enqueue(db: &PgPool, kind: &str, user_id: Uuid) -> Result<bool> {
    enqueue_with(db, kind, user_id, serde_json::json!({})).await
}

/// `enqueue` with a payload (for example `{"lesson_id": ...}`).
pub async fn enqueue_with(db: &PgPool, kind: &str, user_id: Uuid, payload: serde_json::Value) -> Result<bool> {
    let row: Option<(i64,)> = sqlx::query_as(
        "insert into jobs (kind, user_id, priority, payload) values ($1, $2, $3, $4) \
         on conflict do nothing returning id",
    )
    .bind(kind)
    .bind(user_id)
    .bind(priority(kind))
    .bind(payload)
    .fetch_optional(db)
    .await?;
    Ok(row.is_some())
}

/// Atomically takes the next due job, marking it running.
pub async fn claim(db: &PgPool) -> Result<Option<Job>> {
    let job = sqlx::query_as::<_, Job>(
        "update jobs set status = 'running', locked_at = now(), attempts = attempts + 1 \
         where id = (select id from jobs where status = 'queued' and run_after <= now() \
           order by priority, id for update skip locked limit 1) \
         returning id, kind, user_id, attempts, payload",
    )
    .fetch_optional(db)
    .await?;
    Ok(job)
}

pub async fn complete(db: &PgPool, job_id: i64) -> Result<()> {
    sqlx::query("delete from jobs where id = $1").bind(job_id).execute(db).await?;
    Ok(())
}

/// Requeues with backoff of 2^attempts minutes, or marks the job failed after `MAX_ATTEMPTS`.
pub async fn fail(db: &PgPool, job: &Job, error: &str) -> Result<()> {
    let backoff_min = 2i64.pow(job.attempts.clamp(0, 20) as u32);
    let run_after = Utc::now() + ChronoDuration::minutes(backoff_min);
    let status = if job.attempts >= MAX_ATTEMPTS { "failed" } else { "queued" };
    sqlx::query("update jobs set status = $2, run_after = $3, locked_at = null, error = $4 where id = $1")
        .bind(job.id)
        .bind(status)
        .bind(run_after)
        .bind(error)
        .execute(db)
        .await?;
    Ok(())
}

/// Pushes a job we cannot run yet back to the queue, 10 minutes later.
pub async fn defer(db: &PgPool, job_id: i64) -> Result<()> {
    let run_after = Utc::now() + ChronoDuration::minutes(DEFERRED_KINDS_MINUTES);
    sqlx::query("update jobs set status = 'queued', run_after = $2, locked_at = null where id = $1")
        .bind(job_id)
        .bind(run_after)
        .execute(db)
        .await?;
    Ok(())
}

/// Startup recovery: requeues jobs left `running` by a crashed process (locked over 15 min ago).
pub async fn recover_stale(db: &PgPool) -> Result<u64> {
    let res = sqlx::query(
        "update jobs set status = 'queued', locked_at = null \
         where status = 'running' and locked_at < now() - interval '15 minutes'",
    )
    .execute(db)
    .await?;
    Ok(res.rows_affected())
}

/// Claims one job and runs it. Returns `false` when nothing was due.
pub async fn process_next(state: &AppState) -> Result<bool> {
    let Some(job) = claim(&state.db).await? else {
        return Ok(false);
    };
    if !is_known_kind(&job.kind) {
        tracing::debug!(kind = %job.kind, "job kind not implemented yet, deferring");
        defer(&state.db, job.id).await?;
        return Ok(true);
    }
    match dispatch::run(state, &job).await {
        Ok(()) => complete(&state.db, job.id).await?,
        Err(err) => {
            tracing::warn!(kind = %job.kind, job_id = job.id, error = %err, "job failed");
            fail(&state.db, &job, &format!("{err:#}")).await?;
        }
    }
    Ok(true)
}

/// Starts `workers` tasks that loop on `process_next`, sleeping 1 s when the queue is empty.
pub fn spawn_workers(state: AppState, workers: usize) {
    for _ in 0..workers {
        let state = state.clone();
        tokio::spawn(async move {
            loop {
                match process_next(&state).await {
                    Ok(true) => {}
                    Ok(false) => tokio::time::sleep(Duration::from_secs(1)).await,
                    Err(err) => {
                        tracing::error!(error = %err, "job worker error");
                        tokio::time::sleep(Duration::from_secs(1)).await;
                    }
                }
            }
        });
    }
}
