use anyhow::Result;
use chrono::Utc;
use sqlx::PgPool;
use uuid::Uuid;

use super::{ladder, store, week};
use crate::jobs::priority;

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

/// Scheduler helper: queues `refresh_goals` for users with a weakness profile and no goals this week.
pub async fn enqueue_missing(db: &PgPool) -> Result<u64> {
    let week_start = week::week_start(Utc::now().date_naive());
    let res = sqlx::query(&format!(
        "insert into jobs (kind, user_id, priority) \
         select 'refresh_goals', u.id, $1 from users u \
         where not exists (select 1 from goals g where g.user_id = u.id and g.week_start = $2) \
           and {} \
         on conflict do nothing",
        PROFILE_READY.replace("{uid}", "u.id")
    ))
    .bind(priority("refresh_goals"))
    .bind(week_start)
    .execute(db)
    .await?;
    Ok(res.rows_affected())
}
