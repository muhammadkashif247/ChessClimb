mod compute;
mod input;
mod losses;
pub mod types;

use anyhow::Result;
use chrono::{DateTime, Utc};
use serde_json::Value;
use sqlx::PgPool;
use uuid::Uuid;

pub use compute::compute;

/// Job `compute_stats`: recomputes `profiles.all_games`. The weakness profile is left to W2.
pub async fn compute_and_store(db: &PgPool, user_id: Uuid) -> Result<()> {
    let games = input::load(db, user_id).await?;
    let all_games = serde_json::to_value(compute(&games))?;
    sqlx::query(
        "insert into profiles (user_id, all_games, weakness, computed_at) \
         values ($1, $2, '{}'::jsonb, now()) \
         on conflict (user_id) do update set all_games = excluded.all_games, computed_at = now()",
    )
    .bind(user_id)
    .bind(all_games)
    .execute(db)
    .await?;
    Ok(())
}

/// A stored profile as `/v1/insights` returns it.
pub struct Insights {
    pub all_games: Value,
    /// `null` until the weakness profile exists (W2 stores `{}` as a placeholder).
    pub weakness: Value,
    pub computed_at: DateTime<Utc>,
}

pub async fn insights(db: &PgPool, user_id: Uuid) -> Result<Option<Insights>> {
    let row: Option<(Value, Value, DateTime<Utc>)> =
        sqlx::query_as("select all_games, weakness, computed_at from profiles where user_id = $1")
            .bind(user_id)
            .fetch_optional(db)
            .await?;
    Ok(row.map(|(all_games, weakness, computed_at)| {
        let placeholder = weakness.as_object().is_some_and(|o| o.is_empty());
        Insights {
            all_games,
            weakness: if placeholder { Value::Null } else { weakness },
            computed_at,
        }
    }))
}
