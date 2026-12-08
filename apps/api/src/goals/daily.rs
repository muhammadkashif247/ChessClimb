//! `GET /v1/plan/today` (spec 05): today's items, computed per request. The lesson, scenario and
//! tutorial items live in `daily_items`.
use anyhow::Result;
use chrono::{DateTime, NaiveTime, Utc};
use serde::Serialize;
use sqlx::PgPool;
use uuid::Uuid;

use super::daily_items;

const PUZZLE_TARGET: i64 = 10;
const PLAY_TARGET: i64 = 2;

/// One row of `GET /v1/plan/today`. `href` is an app route; `url` is an outside tutorial link.
#[derive(Debug, Default, Serialize, PartialEq)]
pub struct PlanItem {
    pub kind: &'static str,
    pub title: String,
    pub done: i64,
    pub target: i64,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub href: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub url: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub game_id: Option<Uuid>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub lesson_id: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub scenario_id: Option<Uuid>,
}

/// Today's items (UTC day of `now`), computed per request. Order: puzzles, lesson, scenario, review,
/// play, tutorial. An item with nothing to show is left out.
pub async fn today(db: &PgPool, user_id: Uuid, now: DateTime<Utc>) -> Result<Vec<PlanItem>> {
    let start = now.date_naive().and_time(NaiveTime::MIN).and_utc();
    let has_own: bool =
        sqlx::query_scalar("select exists(select 1 from puzzles where user_id = $1 and source = 'own')")
            .bind(user_id)
            .fetch_one(db)
            .await?;
    let solved: i64 = sqlx::query_scalar(
        "select count(*) from puzzle_attempts a join puzzles p on p.id = a.puzzle_id \
         where a.user_id = $1 and a.solved and p.source = 'own' and a.created_at >= $2",
    )
    .bind(user_id)
    .bind(start)
    .fetch_one(db)
    .await?;
    let played: i64 = sqlx::query_scalar("select count(*) from games where user_id = $1 and end_time >= $2")
        .bind(user_id)
        .bind(start)
        .fetch_one(db)
        .await?;
    // An unreviewed loss with a blunder first, then the most recent loss.
    let review: Option<(Uuid, String, bool)> = sqlx::query_as(
        "select g.id, g.opp_username, g.reviewed_at is not null from games g \
         where g.user_id = $1 and g.result = 'loss' \
         order by (g.reviewed_at is null and exists (select 1 from move_analysis m \
           where m.game_id = g.id and m.label = 'blunder')) desc, g.end_time desc limit 1",
    )
    .bind(user_id)
    .fetch_optional(db)
    .await?;
    let (lesson, tutorial) = daily_items::lesson(db, user_id, start).await?;
    let scenario = daily_items::scenario(db, user_id, start).await?;

    let mut items = Vec::new();
    if has_own {
        items.push(PlanItem {
            kind: "puzzles",
            title: format!("Solve {PUZZLE_TARGET} puzzles"),
            done: solved,
            target: PUZZLE_TARGET,
            href: Some("/puzzles".into()),
            ..Default::default()
        });
    }
    items.extend(lesson);
    items.extend(scenario);
    if let Some((game_id, opponent, reviewed)) = review {
        items.push(PlanItem {
            kind: "review",
            title: format!("Review your loss vs {opponent}"),
            done: i64::from(reviewed),
            target: 1,
            href: Some(format!("/review/{game_id}")),
            game_id: Some(game_id),
            ..Default::default()
        });
    }
    items.push(PlanItem {
        kind: "play",
        title: format!("Play {PLAY_TARGET} rapid games — use at least 4 minutes"),
        done: played,
        target: PLAY_TARGET,
        href: Some("https://www.chess.com/play/online".into()),
        ..Default::default()
    });
    items.extend(tutorial);
    cap_done(&mut items);
    Ok(items)
}

/// `done` never shows past `target`.
fn cap_done(items: &mut [PlanItem]) {
    for item in items {
        item.done = item.done.min(item.target);
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn done_is_capped_at_target_for_every_item() {
        let mut items = vec![
            PlanItem { kind: "puzzles", title: String::new(), done: 14, target: 10, ..Default::default() },
            PlanItem { kind: "lesson", title: String::new(), done: 3, target: 1, ..Default::default() },
            PlanItem { kind: "play", title: String::new(), done: 1, target: 2, ..Default::default() },
        ];
        cap_done(&mut items);
        let done: Vec<i64> = items.iter().map(|i| i.done).collect();
        assert_eq!(done, vec![10, 1, 1]);
    }
}
