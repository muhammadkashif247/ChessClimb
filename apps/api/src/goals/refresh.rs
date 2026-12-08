use anyhow::Result;
use chrono::Utc;
use sqlx::PgPool;
use uuid::Uuid;

use super::{ladder, store, week};

/// A profile counts once its weakness has keys. `{}`, `null` and a missing row do not.
const PROFILE_READY: &str =
    "exists (select 1 from profiles p where p.user_id = {uid} and p.weakness not in ('{}'::jsonb, 'null'::jsonb))";

/// Job `refresh_goals`: advances the ladder, then creates this week's goals once and stores progress.
/// Goals wait for the weakness profile, so a user without one gets no goals yet.
pub async fn run(db: &PgPool, user_id: Uuid) -> Result<()> {
    ladder::refresh(db, user_id).await?;
    let ready: bool = sqlx::query_scalar(&format!("select {}", PROFILE_READY.replace("{uid}", "$1")))
        .bind(user_id)
        .fetch_one(db)
        .await?;
    if !ready {
        return Ok(());
    }
    let week_start = week::week_start(Utc::now().date_naive());
    store::ensure_week(db, user_id, week_start).await?;
    store::recompute(db, user_id, week_start).await?;
    Ok(())
}
