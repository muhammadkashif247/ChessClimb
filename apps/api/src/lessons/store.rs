//! Lesson rows (`lessons`) and the user's progress (`lesson_progress`).
use std::collections::HashSet;

use anyhow::{Context, Result};
use sqlx::PgPool;
use uuid::Uuid;

use super::{draft::LessonDraft, topics::Topic};

/// The stored lesson for `id`, if it has been generated.
pub async fn content(db: &PgPool, id: &str) -> Result<Option<LessonDraft>> {
    let raw: Option<serde_json::Value> = sqlx::query_scalar("select content from lessons where id = $1")
        .bind(id)
        .fetch_optional(db)
        .await?;
    raw.map(|v| serde_json::from_value(v).with_context(|| format!("stored lesson {id} is malformed")))
        .transpose()
}

/// Stores a generated lesson. A lesson already stored is left alone.
pub async fn save(db: &PgPool, topic: &Topic, draft: &LessonDraft, model: &str) -> Result<()> {
    sqlx::query(
        "insert into lessons (id, band, topic, content, model) values ($1, $2, $3, $4, $5) \
         on conflict (id) do nothing",
    )
    .bind(&topic.id)
    .bind(&topic.band)
    .bind(&topic.title)
    .bind(serde_json::to_value(draft)?)
    .bind(model)
    .execute(db)
    .await?;
    Ok(())
}

/// The ids of the lessons this user has completed.
pub async fn completed(db: &PgPool, user_id: Uuid) -> Result<HashSet<String>> {
    let ids: Vec<String> = sqlx::query_scalar(
        "select lesson_id from lesson_progress where user_id = $1 and completed_at is not null",
    )
    .bind(user_id)
    .fetch_all(db)
    .await?;
    Ok(ids.into_iter().collect())
}

/// Records a completed quiz. Completing again replaces the earlier score.
pub async fn complete(db: &PgPool, user_id: Uuid, lesson_id: &str, quiz_score: i32) -> Result<()> {
    sqlx::query(
        "insert into lesson_progress (user_id, lesson_id, completed_at, quiz_score) values ($1, $2, now(), $3) \
         on conflict (user_id, lesson_id) do update set completed_at = now(), quiz_score = excluded.quiz_score",
    )
    .bind(user_id)
    .bind(lesson_id)
    .bind(quiz_score)
    .execute(db)
    .await?;
    Ok(())
}
