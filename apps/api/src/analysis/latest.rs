use anyhow::Result;
use serde_json::json;
use uuid::Uuid;

use super::{game, pending, requeue, weakness};
use crate::{jobs, state::AppState};

/// The analysed window: the latest 100 chess games.
pub const WINDOW: i64 = 100;
/// Games per run before the job re-queues itself, so users with several syncs take turns.
const FAIRNESS_BATCH: usize = 5;

/// Job `analyze_latest`. Analyses up to `FAIRNESS_BATCH` games at `ANALYSIS_DEPTH`, then re-queues
/// itself with the remaining ids. When nothing is left it recomputes the weakness profile and queues
/// the follow-up jobs. Failed games are marked and not retried within the same cycle.
pub async fn run(state: &AppState, job_id: i64, user_id: Uuid) -> Result<()> {
    let db = &state.db;
    let mut batch = match requeue::queued_ids(db, job_id).await? {
        Some(ids) => ids,
        None => pending::latest_pending(db, user_id, WINDOW).await?,
    };
    let rest = batch.split_off(batch.len().min(FAIRNESS_BATCH));
    for game_id in &batch {
        game::analyse_stored(state, *game_id, state.cfg.analysis_depth).await?;
    }
    if !rest.is_empty() {
        return requeue::replace(db, job_id, "analyze_latest", user_id, json!({"game_ids": rest})).await;
    }
    if pending::latest_has_unanalysed(db, user_id, WINDOW).await? {
        return requeue::replace(db, job_id, "analyze_latest", user_id, json!({})).await;
    }
    weakness::recompute(db, user_id).await?;
    jobs::enqueue(db, "build_training", user_id).await?;
    jobs::enqueue(db, "refresh_goals", user_id).await?;
    if !pending::older_unanalysed(db, user_id, WINDOW, 1).await?.is_empty() {
        jobs::enqueue(db, "analyze_background", user_id).await?;
    }
    Ok(())
}
