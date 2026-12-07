use std::time::Duration;

use anyhow::Result;

use super::priority;
use super::prune;
use crate::{goals, state::AppState};

const TICK: Duration = Duration::from_secs(600);
const PRUNE_EVERY: Duration = Duration::from_secs(6 * 3600);

/// Every 10 minutes, queue `sync_incremental` for users whose last sync is stale. Every 6 hours, prune.
pub fn spawn(state: AppState) {
    let ticker = state.clone();
    tokio::spawn(async move {
        let mut tick = tokio::time::interval(TICK);
        loop {
            tick.tick().await;
            if let Err(err) = tick_once(&ticker).await {
                tracing::warn!(error = %err, "scheduler tick failed");
            }
        }
    });
    tokio::spawn(async move {
        let mut tick = tokio::time::interval(PRUNE_EVERY);
        loop {
            tick.tick().await;
            if let Err(err) = prune::run(&state.db).await {
                tracing::warn!(error = %err, "housekeeping failed");
            }
        }
    });
}

/// Returns how many sync jobs were queued.
pub async fn tick_once(state: &AppState) -> Result<u64> {
    let res = sqlx::query(
        "insert into jobs (kind, user_id, priority) \
         select 'sync_incremental', u.id, $1 from users u \
         where (u.last_synced_at is null or u.last_synced_at < now() - make_interval(hours => $2::int)) \
           and not exists (select 1 from jobs j where j.user_id = u.id \
                and j.kind in ('sync_full', 'sync_incremental') and j.status in ('queued', 'running')) \
         on conflict do nothing",
    )
    .bind(priority("sync_incremental"))
    .bind(state.cfg.sync_interval_hours as i32)
    .execute(&state.db)
    .await?;
    goals::refresh::enqueue_missing(&state.db).await?;
    Ok(res.rows_affected())
}
