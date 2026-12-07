//! The lesson, scenario and tutorial items of the daily plan (spec 05). "Done" counts today's activity.
use anyhow::Result;
use chrono::{DateTime, Utc};
use sqlx::PgPool;
use uuid::Uuid;

use super::daily::PlanItem;
use crate::{lessons::list, scenarios::rules};

/// The next lesson for the user's band: the first uncompleted one, recommended topics first, with its
/// first tutorial. Returns `(lesson, tutorial)`, each None when there is nothing to show.
pub async fn lesson(db: &PgPool, user_id: Uuid, start: DateTime<Utc>) -> Result<(Option<PlanItem>, Option<PlanItem>)> {
    let listing = list::list(db, user_id).await?;
    let Some(next) = listing.items.iter().find(|l| l.band == listing.band && !l.completed) else {
        return Ok((None, None));
    };
    let done: i64 = sqlx::query_scalar("select count(*) from lesson_progress where user_id = $1 and completed_at >= $2")
        .bind(user_id)
        .bind(start)
        .fetch_one(db)
        .await?;
    let lesson = PlanItem {
        kind: "lesson",
        title: next.title.clone(),
        done,
        target: 1,
        href: Some(format!("/lessons/{}", next.id)),
        lesson_id: Some(next.id.clone()),
        ..Default::default()
    };
    let tutorial = next.tutorials.first().map(|t| PlanItem {
        kind: "tutorial",
        title: t.title.clone(),
        done: 0,
        target: 1,
        url: Some(t.url.clone()),
        ..Default::default()
    });
    Ok((Some(lesson), tutorial))
}

/// The newest scenario the user has not passed yet. `done` counts today's passed runs.
pub async fn scenario(db: &PgPool, user_id: Uuid, start: DateTime<Utc>) -> Result<Option<PlanItem>> {
    let next: Option<(Uuid, String, i32, String)> = sqlx::query_as(
        "select s.id, s.theme, s.ply, g.opp_username from scenarios s join games g on g.id = s.game_id \
         where s.user_id = $1 and not exists \
           (select 1 from scenario_runs r where r.scenario_id = s.id and r.status = 'passed') \
         order by g.end_time desc, s.ply limit 1",
    )
    .bind(user_id)
    .fetch_optional(db)
    .await?;
    let Some((id, theme, ply, opponent)) = next else {
        return Ok(None);
    };
    let done: i64 = sqlx::query_scalar(
        "select count(*) from scenario_runs where user_id = $1 and status = 'passed' and created_at >= $2",
    )
    .bind(user_id)
    .bind(start)
    .fetch_one(db)
    .await?;
    Ok(Some(PlanItem {
        kind: "scenario",
        title: format!("{}: game vs {opponent}, move {}", rules::title(&theme), ply / 2 + 1),
        done,
        target: 1,
        href: Some(format!("/scenarios/run/{id}")),
        scenario_id: Some(id),
        ..Default::default()
    }))
}
