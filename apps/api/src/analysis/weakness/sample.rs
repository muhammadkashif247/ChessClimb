//! The games a weakness profile is built from, and the user's ratings.
use anyhow::Result;
use sqlx::PgPool;
use uuid::Uuid;

use crate::analysis::{latest::WINDOW, pending::RANKED};

#[derive(Debug, Clone, sqlx::FromRow)]
pub struct SampleGame {
    pub id: Uuid,
    pub time_class: String,
    pub result: String,
}

#[derive(Debug, Clone, sqlx::FromRow)]
pub struct MoveFact {
    pub game_id: Uuid,
    pub label: String,
    pub time_spent: Option<f32>,
    pub cp_before: Option<i32>,
    pub mate_before: Option<i32>,
}

#[derive(Debug, Default)]
pub struct Sample {
    pub games: Vec<SampleGame>,
    /// One entry per tag row of the sample games (a tag may repeat across games and plies).
    pub tags: Vec<String>,
    pub moves: Vec<MoveFact>,
}

#[derive(Debug, sqlx::FromRow)]
pub struct UserRating {
    pub primary_time_class: Option<String>,
    pub game_rating: Option<i32>,
    pub puzzle_rating: f32,
}

pub async fn user_rating(db: &PgPool, user_id: Uuid) -> Result<UserRating> {
    let rating = sqlx::query_as::<_, UserRating>(
        "select primary_time_class, game_rating, puzzle_rating from users where id = $1",
    )
    .bind(user_id)
    .fetch_one(db)
    .await?;
    Ok(rating)
}

/// Analysed games of the latest window in the primary time class. Falls back to every analysed game
/// in the window when there are none of that class.
pub async fn load(db: &PgPool, user_id: Uuid, primary: Option<&str>) -> Result<Sample> {
    let analysed = sqlx::query_as::<_, SampleGame>(&format!(
        "{RANKED} select id, time_class, result from ranked where rn <= $2 and analysis_status = 'done'"
    ))
    .bind(user_id)
    .bind(WINDOW)
    .fetch_all(db)
    .await?;
    let games = match primary {
        Some(class) if analysed.iter().any(|g| g.time_class == class) => {
            analysed.into_iter().filter(|g| g.time_class == class).collect()
        }
        _ => analysed,
    };
    let ids: Vec<Uuid> = games.iter().map(|g| g.id).collect();
    let tags = sqlx::query_scalar::<_, String>("select tag from game_tags where game_id = any($1)")
        .bind(&ids)
        .fetch_all(db)
        .await?;
    let moves = sqlx::query_as::<_, MoveFact>(
        "select game_id, label, time_spent, cp_before, mate_before from move_analysis where game_id = any($1)",
    )
    .bind(&ids)
    .fetch_all(db)
    .await?;
    Ok(Sample { games, tags, moves })
}
