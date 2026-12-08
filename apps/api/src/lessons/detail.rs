//! `GET /v1/lessons/{id}`: the topic outline, its free tutorials, and the user's own content (null
//! until they generate it in the browser).
use anyhow::Result;
use serde::Serialize;
use sqlx::PgPool;
use uuid::Uuid;

use super::{draft::LessonDraft, store, topics::{self, Tutorial}};

#[derive(Debug, Serialize)]
pub struct TopicOutline {
    pub title: String,
    pub band: String,
    pub theme: String,
    pub objectives: Vec<String>,
}

/// Contract `GET /lessons/{id}`.
#[derive(Debug, Serialize)]
pub struct LessonView {
    pub id: String,
    pub topic: TopicOutline,
    pub tutorials: Vec<Tutorial>,
    pub content: Option<LessonDraft>,
}

/// `None` when `id` is not a known topic.
pub async fn detail(db: &PgPool, user_id: Uuid, id: &str) -> Result<Option<LessonView>> {
    let Some(topic) = topics::find(id) else {
        return Ok(None);
    };
    let content = store::content(db, user_id, id).await?;
    Ok(Some(LessonView {
        id: topic.id.clone(),
        topic: TopicOutline {
            title: topic.title.clone(),
            band: topic.band.clone(),
            theme: topic.theme.clone(),
            objectives: topic.objectives.clone(),
        },
        tutorials: topic.tutorials.clone(),
        content,
    }))
}
