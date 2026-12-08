//! `users.sync_state` reads and writes, and the per-user advisory lock that serialises sync steps.
use anyhow::Result;
use serde_json::Value;
use sqlx::{PgConnection, PgExecutor};
use uuid::Uuid;

use super::archives::START_CURSOR;
use crate::user::SyncState;

/// Takes the user's sync lock until the transaction ends. False when another step holds it.
pub async fn try_lock(conn: &mut PgConnection, user_id: Uuid) -> Result<bool> {
    Ok(sqlx::query_scalar("select pg_try_advisory_xact_lock(hashtext($1::text))")
        .bind(user_id)
        .fetch_one(&mut *conn)
        .await?)
}

/// The sync state and the cursor (the last month fetched in this round). A round begun before the
/// newest-first walk has an empty or missing cursor; that reads as `START_CURSOR`, so its months still store.
pub async fn read(db: impl PgExecutor<'_>, user_id: Uuid) -> Result<(SyncState, String)> {
    let raw: Option<Value> = sqlx::query_scalar("select sync_state from users where id = $1")
        .bind(user_id)
        .fetch_optional(db)
        .await?;
    let raw = raw.unwrap_or(Value::Null);
    let cursor = raw["cursor"].as_str().filter(|c| !c.is_empty()).unwrap_or(START_CURSOR).to_string();
    Ok((serde_json::from_value(raw).unwrap_or_default(), cursor))
}

/// True when a round began under a minute ago, or a sync finished under five minutes ago. A `start` in
/// that window is ignored.
pub async fn recently_started(db: impl PgExecutor<'_>, user_id: Uuid) -> Result<bool> {
    Ok(sqlx::query_scalar(
        "select exists(select 1 from users where id = $1 and (sync_started_at > now() - interval '60 seconds' \
         or last_synced_at > now() - interval '5 minutes'))",
    )
    .bind(user_id)
    .fetch_one(db)
    .await?)
}

/// Writes `users.sync_state`.
pub async fn set_progress(
    db: impl PgExecutor<'_>,
    user_id: Uuid,
    status: &str,
    done: i32,
    total: i32,
    cursor: &str,
) -> Result<()> {
    sqlx::query(
        "update users set sync_state = jsonb_build_object('status', $2::text, 'months_done', $3::int, \
         'months_total', $4::int, 'cursor', $5::text, \
         'games_total', (select count(*) from games where user_id = $1)) where id = $1",
    )
    .bind(user_id)
    .bind(status)
    .bind(done)
    .bind(total)
    .bind(cursor)
    .execute(db)
    .await?;
    Ok(())
}
