use anyhow::Result;
use serde_json::json;
use uuid::Uuid;

use super::{game, latest::WINDOW, pending, requeue};
use crate::state::AppState;

/// Older games per job (spec 02).
const BATCH: i64 = 10;

/// Job `analyze_background`: older games at `BACKGROUND_DEPTH`, ten per run, re-queued until none are
/// left. It only adds move rows and tags for own-blunder puzzles; it never changes the profile.
pub async fn run(state: &AppState, job_id: i64, user_id: Uuid) -> Result<()> {
    let db = &state.db;
    let ids = pending::older_unanalysed(db, user_id, WINDOW, BATCH).await?;
    for game_id in &ids {
        game::analyse_stored(state, *game_id, state.cfg.background_depth).await?;
    }
    crate::puzzles::own::create_for_games(db, user_id, &ids).await?;
    if !pending::older_unanalysed(db, user_id, WINDOW, 1).await?.is_empty() {
        return requeue::replace(db, job_id, "analyze_background", user_id, json!({})).await;
    }
    Ok(())
}
