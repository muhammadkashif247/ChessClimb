use anyhow::Result;
use sqlx::PgPool;
use uuid::Uuid;

use crate::{jobs, state::AppState};

/// After the months are done: refresh ratings, mark the sync done, queue the stats and analysis jobs.
pub async fn finish(state: &AppState, user_id: Uuid, username: &str, progress: (i32, i32)) -> Result<()> {
    let db = &state.db;
    let primary = primary_time_class(db, user_id).await?;
    let stats = state.chesscom.stats(username).await?.unwrap_or_default();
    let game_rating = primary.as_deref().and_then(|c| stats.class_rating(c));
    let has_attempts =
        sqlx::query_scalar::<_, bool>("select exists(select 1 from puzzle_attempts where user_id = $1)")
            .bind(user_id)
            .fetch_one(db)
            .await?;
    let tactics = if has_attempts { None } else { stats.tactics_rating().map(|r| r as f32) };
    sqlx::query(
        "update users set game_rating = $2, primary_time_class = $3, \
         puzzle_rating = coalesce($4, puzzle_rating), last_synced_at = now(), \
         sync_state = jsonb_build_object('status', 'done', 'months_done', $5::int, 'months_total', $6::int, \
           'games_total', (select count(*) from games where user_id = $1)) \
         where id = $1",
    )
    .bind(user_id)
    .bind(game_rating)
    .bind(primary)
    .bind(tactics)
    .bind(progress.0)
    .bind(progress.1)
    .execute(db)
    .await?;
    jobs::enqueue(db, "compute_stats", user_id).await?;
    jobs::enqueue(db, "analyze_latest", user_id).await?;
    Ok(())
}

/// The time class with the most games among the latest 100 chess games.
async fn primary_time_class(db: &PgPool, user_id: Uuid) -> Result<Option<String>> {
    let class = sqlx::query_scalar::<_, String>(
        "select time_class from (select time_class from games where user_id = $1 and rules = 'chess' \
         order by end_time desc limit 100) recent group by time_class \
         order by count(*) desc, time_class limit 1",
    )
    .bind(user_id)
    .fetch_optional(db)
    .await?;
    Ok(class)
}
