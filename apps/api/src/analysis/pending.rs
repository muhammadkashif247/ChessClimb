//! Which games still need analysis. Ranks are by `end_time` (newest first), chess games only.
use anyhow::Result;
use sqlx::PgPool;
use uuid::Uuid;

/// CTE `ranked`: the user's chess games, newest first as `rn` (bind the user id as `$1`).
pub const RANKED: &str = "with ranked as (select id, time_class, result, analysis_status, \
    row_number() over (order by end_time desc, id) as rn from games where user_id = $1 and rules = 'chess')";

/// The latest `window` games that are new, queued or failed, newest first.
pub async fn latest_pending(db: &PgPool, user_id: Uuid, window: i64) -> Result<Vec<Uuid>> {
    let sql = format!(
        "{RANKED} select id from ranked where rn <= $2 and analysis_status in ('none', 'queued', 'failed') order by rn"
    );
    let ids = sqlx::query_scalar::<_, Uuid>(&sql)
        .bind(user_id)
        .bind(window)
        .fetch_all(db)
        .await?;
    Ok(ids)
}

/// Whether any of the latest `window` games is new or queued (failed games do not count).
pub async fn latest_has_unanalysed(db: &PgPool, user_id: Uuid, window: i64) -> Result<bool> {
    let sql = format!(
        "{RANKED} select exists(select 1 from ranked where rn <= $2 and analysis_status in ('none', 'queued'))"
    );
    let found = sqlx::query_scalar::<_, bool>(&sql)
        .bind(user_id)
        .bind(window)
        .fetch_one(db)
        .await?;
    Ok(found)
}

/// Up to `limit` games older than the latest `window` that are still new or queued, newest first.
pub async fn older_unanalysed(db: &PgPool, user_id: Uuid, window: i64, limit: i64) -> Result<Vec<Uuid>> {
    let sql = format!(
        "{RANKED} select id from ranked where rn > $2 and analysis_status in ('none', 'queued') order by rn limit $3"
    );
    let ids = sqlx::query_scalar::<_, Uuid>(&sql)
        .bind(user_id)
        .bind(window)
        .bind(limit)
        .fetch_all(db)
        .await?;
    Ok(ids)
}
