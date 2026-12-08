//! `GET /v1/lessons`: the user's band first, then the next band. Recommended topics (theme is a
//! weakness key) come first within each band.
use anyhow::Result;
use serde::Serialize;
use sqlx::PgPool;
use uuid::Uuid;

use super::{band::{band_for, next_band}, store, topics::{self, Topic, Tutorial}};
use crate::coach::profile;

#[derive(Debug, Serialize)]
pub struct LessonItem {
    pub id: String,
    pub band: String,
    pub title: String,
    pub theme: String,
    pub recommended: bool,
    pub completed: bool,
    pub generated: bool,
    pub tutorials: Vec<Tutorial>,
}

#[derive(Debug, Serialize)]
pub struct LessonList {
    pub band: String,
    pub items: Vec<LessonItem>,
}

pub async fn list(db: &PgPool, user_id: Uuid) -> Result<LessonList> {
    let prof = profile::load(db, user_id).await?;
    let band = band_for(prof.rating);
    let done = store::completed(db, user_id).await?;
    let have = store::generated(db, user_id).await?;
    let mut items = Vec::new();
    for wanted in [Some(band.as_str()), next_band(&band)].into_iter().flatten() {
        let mut in_band: Vec<&Topic> = topics::all().iter().filter(|t| t.band == wanted).collect();
        let recommended = |t: &Topic| prof.weak_keys.contains(&t.theme);
        in_band.sort_by_key(|t| !recommended(t));
        items.extend(in_band.into_iter().map(|t| LessonItem {
            id: t.id.clone(),
            band: t.band.clone(),
            title: t.title.clone(),
            theme: t.theme.clone(),
            recommended: recommended(t),
            completed: done.contains(&t.id),
            generated: have.contains(&t.id),
            tutorials: t.tutorials.clone(),
        }));
    }
    Ok(LessonList { band, items })
}
