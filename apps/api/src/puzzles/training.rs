//! Job `build_training`, queued by `analyze_latest`: own-blunder puzzles and scenarios from the latest
//! analysed games. No engine work, so it is cheap and safe to repeat.
use anyhow::Result;
use uuid::Uuid;

use super::own;
use crate::{
    analysis::{latest::WINDOW, pending::RANKED},
    scenarios::extract,
    state::AppState,
};

pub async fn run(state: &AppState, user_id: Uuid) -> Result<()> {
    let db = &state.db;
    let sql = format!("{RANKED} select id from ranked where rn <= $2 and analysis_status = 'done' order by rn");
    let ids = sqlx::query_scalar::<_, Uuid>(&sql)
        .bind(user_id)
        .bind(WINDOW)
        .fetch_all(db)
        .await?;
    own::create_for_games(db, user_id, &ids).await?;
    extract::run(db, user_id).await
}
