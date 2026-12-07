use anyhow::{anyhow, Result};

use super::Job;
use crate::{goals, state::AppState, stats, sync};

/// Kinds implemented in W1. Other kinds are deferred, never failed.
pub fn is_known_kind(kind: &str) -> bool {
    matches!(kind, "sync_full" | "sync_incremental" | "compute_stats" | "refresh_goals")
}

pub async fn run(state: &AppState, job: &Job) -> Result<()> {
    let user_id = job.user_id.ok_or_else(|| anyhow!("job {} has no user", job.id))?;
    match job.kind.as_str() {
        "sync_full" => sync::sync_full(state, user_id).await,
        "sync_incremental" => sync::sync_incremental(state, user_id).await,
        "compute_stats" => stats::compute_and_store(&state.db, user_id).await,
        "refresh_goals" => goals::refresh::run(&state.db, user_id).await,
        other => Err(anyhow!("no handler for job kind {other}")),
    }
}
