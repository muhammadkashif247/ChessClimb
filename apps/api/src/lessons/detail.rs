//! `GET /v1/lessons/{id}`: the stored lesson, or a `generate_lesson` job and "generating".
use anyhow::Result;
use serde::Serialize;
use sqlx::PgPool;
use uuid::Uuid;

use super::{draft::{QuizItem, Section}, store, topics::{self, Tutorial}};
use crate::jobs;

/// Contract lesson page.
#[derive(Debug, Serialize)]
pub struct LessonPage {
    pub id: String,
    pub title: String,
    pub summary: String,
    pub sections: Vec<Section>,
    pub quiz: Vec<QuizItem>,
    pub tutorials: Vec<Tutorial>,
}

pub enum Detail {
    Ready(LessonPage),
    Generating,
}

/// `None` when `id` is not a known topic.
pub async fn detail(db: &PgPool, user_id: Uuid, id: &str) -> Result<Option<Detail>> {
    let Some(topic) = topics::find(id) else {
        return Ok(None);
    };
    let Some(draft) = store::content(db, id).await? else {
        jobs::enqueue_with(db, "generate_lesson", user_id, serde_json::json!({"lesson_id": id})).await?;
        return Ok(Some(Detail::Generating));
    };
    Ok(Some(Detail::Ready(LessonPage {
        id: topic.id.clone(),
        title: draft.title,
        summary: draft.summary,
        sections: draft.sections,
        quiz: draft.quiz,
        tutorials: topic.tutorials.clone(),
    })))
}
