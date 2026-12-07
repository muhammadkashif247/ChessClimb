//! What the coach knows about a player: the rating and the weakness keys in `profiles`.
use anyhow::Result;
use serde_json::Value;
use sqlx::PgPool;
use uuid::Uuid;

pub struct Profile {
    pub rating: Option<i32>,
    pub weak_keys: Vec<String>,
}

pub async fn load(db: &PgPool, user_id: Uuid) -> Result<Profile> {
    let rating = sqlx::query_scalar::<_, Option<i32>>("select game_rating from users where id = $1")
        .bind(user_id)
        .fetch_optional(db)
        .await?
        .flatten();
    let weakness = sqlx::query_scalar::<_, Value>("select weakness from profiles where user_id = $1")
        .bind(user_id)
        .fetch_optional(db)
        .await?;
    let weak_keys = weakness
        .as_ref()
        .and_then(|w| w["top"].as_array())
        .map(|top| top.iter().filter_map(|t| t["key"].as_str().map(str::to_string)).collect())
        .unwrap_or_default();
    Ok(Profile { rating, weak_keys })
}
