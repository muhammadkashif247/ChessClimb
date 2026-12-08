use anyhow::Result;
use chrono::{DateTime, Utc};
use sqlx::PgConnection;
use uuid::Uuid;

/// The `games` columns the all-games stats need, oldest first.
#[derive(Debug, Clone, sqlx::FromRow)]
pub struct StatGame {
    pub time_class: String,
    pub color: String,
    pub result: String,
    pub my_result_code: String,
    pub my_rating: i32,
    pub opening: Option<String>,
    pub ply_count: i32,
    pub end_time: DateTime<Utc>,
    /// Null for games outside the newest window (pruned).
    pub my_clocks: Option<Vec<f32>>,
}

pub async fn load(conn: &mut PgConnection, user_id: Uuid) -> Result<Vec<StatGame>> {
    let games = sqlx::query_as::<_, StatGame>(
        "select time_class, color, result, my_result_code, my_rating, opening, ply_count, end_time, my_clocks \
         from games where user_id = $1 and rules = 'chess' order by end_time, id",
    )
    .bind(user_id)
    .fetch_all(&mut *conn)
    .await?;
    Ok(games)
}
