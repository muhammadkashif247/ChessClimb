//! Daily counters in `llm_usage` (UTC day): the global call budget and per-user coach chat counts.
use chrono::{NaiveDate, Utc};
use sqlx::PgPool;
use uuid::Uuid;

use super::LlmError;

/// The `kind` of the global budget row. Its `user_id` is the nil UUID.
pub const GLOBAL_KIND: &str = "all";
/// The `kind` of a user's coach chat counter.
pub const CHAT_KIND: &str = "chat";

pub fn today() -> NaiveDate {
    Utc::now().date_naive()
}

/// Adds one to today's counter and returns the new value.
pub async fn bump(db: &PgPool, user: Uuid, kind: &str) -> Result<i64, sqlx::Error> {
    let count: i32 = sqlx::query_scalar(
        "insert into llm_usage (day, user_id, kind, count) values ($1, $2, $3, 1) \
         on conflict (day, user_id, kind) do update set count = llm_usage.count + 1 returning count",
    )
    .bind(today())
    .bind(user)
    .bind(kind)
    .fetch_one(db)
    .await?;
    Ok(i64::from(count))
}

/// Today's counter value, 0 when there is none yet.
pub async fn read(db: &PgPool, user: Uuid, kind: &str) -> Result<i64, sqlx::Error> {
    let count: Option<i32> =
        sqlx::query_scalar("select count from llm_usage where day = $1 and user_id = $2 and kind = $3")
            .bind(today())
            .bind(user)
            .bind(kind)
            .fetch_optional(db)
            .await?;
    Ok(count.map_or(0, i64::from))
}

/// Takes one unit of `kind` for `user` if fewer than `limit` have been taken today. Returns the new count,
/// or `None` when the allowance is used up. A single atomic statement, so concurrent requests cannot both
/// take the last unit.
pub async fn reserve(db: &PgPool, user: Uuid, kind: &str, limit: i64) -> Result<Option<i64>, sqlx::Error> {
    let count: Option<i32> = sqlx::query_scalar(
        "insert into llm_usage (day, user_id, kind, count) select $1, $2, $3, 1 where $4 > 0 \
         on conflict (day, user_id, kind) do update set count = llm_usage.count + 1 \
         where llm_usage.count < $4 returning count",
    )
    .bind(today())
    .bind(user)
    .bind(kind)
    .bind(limit)
    .fetch_optional(db)
    .await?;
    Ok(count.map(i64::from))
}

/// Gives back one unit taken by `reserve`, when the call it paid for failed.
pub async fn release(db: &PgPool, user: Uuid, kind: &str) -> Result<(), sqlx::Error> {
    sqlx::query("update llm_usage set count = count - 1 where day = $1 and user_id = $2 and kind = $3 and count > 0")
        .bind(today())
        .bind(user)
        .bind(kind)
        .execute(db)
        .await?;
    Ok(())
}

/// Counts one provider call against the global budget. Going over `budget` is `LlmError::Budget`.
pub async fn spend_global(db: &PgPool, budget: i64) -> Result<(), LlmError> {
    let used = bump(db, Uuid::nil(), GLOBAL_KIND).await?;
    if used > budget {
        return Err(LlmError::Budget);
    }
    Ok(())
}
