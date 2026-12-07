use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use sqlx::PgPool;
use uuid::Uuid;

/// `users.sync_state` as the API exposes it. An empty `{}` reads as idle.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(default)]
pub struct SyncState {
    pub status: String,
    pub months_done: i32,
    pub months_total: i32,
    pub games_total: i64,
}

impl Default for SyncState {
    fn default() -> Self {
        Self {
            status: "idle".into(),
            months_done: 0,
            months_total: 0,
            games_total: 0,
        }
    }
}

/// Contract `User`.
#[derive(Debug, Serialize)]
pub struct User {
    pub id: Uuid,
    pub username: String,
    pub avatar_url: Option<String>,
    pub game_rating: Option<i32>,
    pub primary_time_class: Option<String>,
    pub puzzle_rating: f32,
    pub last_synced_at: Option<DateTime<Utc>>,
    pub sync_state: SyncState,
}

#[derive(sqlx::FromRow)]
struct UserRow {
    id: Uuid,
    username: String,
    avatar_url: Option<String>,
    game_rating: Option<i32>,
    primary_time_class: Option<String>,
    puzzle_rating: f32,
    last_synced_at: Option<DateTime<Utc>>,
    sync_state: serde_json::Value,
}

pub async fn load(db: &PgPool, user_id: Uuid) -> anyhow::Result<Option<User>> {
    let row = sqlx::query_as::<_, UserRow>(
        "select id, username, avatar_url, game_rating, primary_time_class, puzzle_rating, \
         last_synced_at, sync_state from users where id = $1",
    )
    .bind(user_id)
    .fetch_optional(db)
    .await?;
    Ok(row.map(|r| User {
        id: r.id,
        username: r.username,
        avatar_url: r.avatar_url,
        game_rating: r.game_rating,
        primary_time_class: r.primary_time_class,
        puzzle_rating: r.puzzle_rating,
        last_synced_at: r.last_synced_at,
        sync_state: serde_json::from_value(r.sync_state).unwrap_or_default(),
    }))
}

/// Deletes the user; sessions, games, jobs and everything else cascade. `llm_usage` has no foreign key,
/// so its rows for the user are deleted here.
pub async fn delete(db: &PgPool, user_id: Uuid) -> anyhow::Result<()> {
    let mut tx = db.begin().await?;
    sqlx::query("delete from llm_usage where user_id = $1").bind(user_id).execute(&mut *tx).await?;
    sqlx::query("delete from users where id = $1").bind(user_id).execute(&mut *tx).await?;
    tx.commit().await?;
    Ok(())
}
