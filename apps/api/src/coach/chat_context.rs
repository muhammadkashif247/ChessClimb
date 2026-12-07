//! The player context the coach chat is given: weak spots, ladder target, this week's goals and the last 5 games.
use anyhow::Result;
use chrono::Utc;
use sqlx::PgPool;
use uuid::Uuid;

use super::profile::Profile;
use crate::goals::week::week_start;

#[derive(Debug, sqlx::FromRow)]
struct GameLine {
    result: String,
    opening: Option<String>,
    tags: Vec<String>,
}

/// Plain-text context lines for the system prompt.
pub async fn text(db: &PgPool, user_id: Uuid, prof: &Profile) -> Result<String> {
    let mut lines = Vec::new();
    let weak = if prof.weak_keys.is_empty() { "none yet".to_string() } else { prof.weak_keys.join(", ") };
    lines.push(format!("Weak spots: {weak}"));
    lines.push(format!("Current rating: {}", prof.rating.map_or("unknown".to_string(), |r| r.to_string())));

    let target: Option<i32> = sqlx::query_scalar("select target_rating from ladder where user_id = $1")
        .bind(user_id)
        .fetch_optional(db)
        .await?;
    if let Some(target) = target {
        lines.push(format!("Ladder target: {target}"));
    }

    let goals: Vec<(String, i32, i32)> = sqlx::query_as(
        "select title, progress, target from goals where user_id = $1 and week_start = $2 and status = 'active'",
    )
    .bind(user_id)
    .bind(week_start(Utc::now().date_naive()))
    .fetch_all(db)
    .await?;
    for (title, progress, target) in goals {
        lines.push(format!("Active goal: {title} ({progress}/{target})"));
    }

    let games = sqlx::query_as::<_, GameLine>(
        "select g.result, g.opening, array(select t.tag from game_tags t where t.game_id = g.id and t.ply >= 0 \
         order by t.tag) as tags from games g where g.user_id = $1 order by g.end_time desc limit 5",
    )
    .bind(user_id)
    .fetch_all(db)
    .await?;
    for game in games {
        let tags = if game.tags.is_empty() { "none".to_string() } else { game.tags.join(", ") };
        let opening = game.opening.unwrap_or_else(|| "unknown opening".into());
        lines.push(format!("Recent game: {} as {opening}; tags: {tags}", game.result));
    }
    Ok(lines.join("\n"))
}
