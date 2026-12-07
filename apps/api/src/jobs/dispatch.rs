use anyhow::{anyhow, Result};

use super::Job;
use crate::{analysis, goals, lessons, puzzles, state::AppState, stats, sync};

/// Implemented job kinds. Other kinds are deferred, never failed.
pub fn is_known_kind(kind: &str) -> bool {
    matches!(
        kind,
        "sync_full"
            | "sync_incremental"
            | "compute_stats"
            | "analyze_latest"
            | "analyze_background"
            | "refresh_goals"
            | "build_training"
            | "generate_lesson"
    )
}

pub async fn run(state: &AppState, job: &Job) -> Result<()> {
    let user_id = job.user_id.ok_or_else(|| anyhow!("job {} has no user", job.id))?;
    match job.kind.as_str() {
        "sync_full" => sync::sync_full(state, user_id).await,
        "sync_incremental" => sync::sync_incremental(state, user_id).await,
        "compute_stats" => stats::compute_and_store(&state.db, user_id).await,
        "analyze_latest" => analysis::latest::run(state, job.id, user_id).await,
        "analyze_background" => analysis::background::run(state, job.id, user_id).await,
        "refresh_goals" => goals::refresh::run(&state.db, user_id).await,
        "build_training" => puzzles::training::run(state, user_id).await,
        "generate_lesson" => lessons::generate::run_job(state, &job.payload).await,
        other => Err(anyhow!("no handler for job kind {other}")),
    }
}
