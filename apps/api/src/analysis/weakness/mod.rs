//! The weakness profile (`profiles.weakness`). Rebuilt after `analyze_latest`; never by background runs.
mod bench;
mod metrics;
mod sample;
mod score;

use anyhow::Result;
use serde::Serialize;
use sqlx::PgPool;
use uuid::Uuid;

use metrics::Metrics;
use score::Top;

#[derive(Debug, Serialize)]
pub struct Weakness {
    pub games: usize,
    pub band: String,
    pub rating: Option<i32>,
    pub puzzle_rating: i32,
    pub metrics: Metrics,
    pub top: Vec<Top>,
    pub themes: Vec<&'static str>,
}

/// Recomputes the profile from the latest analysed games and stores it, keeping `all_games` intact.
pub async fn recompute(db: &PgPool, user_id: Uuid) -> Result<()> {
    let user = sample::user_rating(db, user_id).await?;
    let sample = sample::load(db, user_id, user.primary_time_class.as_deref()).await?;
    let metrics = metrics::compute(&sample, user.game_rating, user.puzzle_rating);
    let band = score::band(user.game_rating);
    let target = bench::benchmarks().get(&band).cloned().unwrap_or_default();
    let top = score::rank(&metrics, &target);
    let weakness = Weakness {
        games: sample.games.len(),
        rating: user.game_rating,
        puzzle_rating: user.puzzle_rating.round() as i32,
        themes: score::themes(&top),
        band,
        metrics,
        top,
    };
    sqlx::query(
        "insert into profiles (user_id, all_games, weakness, computed_at) \
         values ($1, '{}'::jsonb, $2, now()) \
         on conflict (user_id) do update set weakness = excluded.weakness, computed_at = now()",
    )
    .bind(user_id)
    .bind(serde_json::to_value(&weakness)?)
    .execute(db)
    .await?;
    Ok(())
}
