use anyhow::Result;
use chrono::Utc;
use sqlx::PgPool;
use uuid::Uuid;

use super::{ladder, store, week};
use crate::jobs::priority;

/// Job `refresh_goals`: advances the ladder, creates this week's goals once, and stores progress.
pub async fn run(db: &PgPool, user_id: Uuid) -> Result<()> {
    ladder::refresh(db, user_id).await?;
    let week_start = week::week_start(Utc::now().date_naive());
    store::ensure_week(db, user_id, week_start).await?;
    store::recompute(db, user_id, week_start).await?;
    Ok(())
}

/// Scheduler helper: queues `refresh_goals` for users with no goals in the current week.
pub async fn enqueue_missing(db: &PgPool) -> Result<u64> {
    let week_start = week::week_start(Utc::now().date_naive());
    let res = sqlx::query(
        "insert into jobs (kind, user_id, priority) \
         select 'refresh_goals', u.id, $1 from users u \
         where not exists (select 1 from goals g where g.user_id = u.id and g.week_start = $2) \
         on conflict do nothing",
    )
    .bind(priority("refresh_goals"))
    .bind(week_start)
    .execute(db)
    .await?;
    Ok(res.rows_affected())
}
