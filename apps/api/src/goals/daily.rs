//! `GET /v1/plan/today` (spec 05): today's items, computed per request. The lesson, scenario and
//! tutorial items live in `daily_items`.
use anyhow::Result;
use chrono::{DateTime, NaiveTime, Utc};
use serde::Serialize;
use sqlx::PgPool;
use uuid::Uuid;

use super::daily_items;
use crate::habits;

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
    /// Why the item is here, when it follows the user's top habit.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub reason: Option<String>,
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
    let due = own_due(db, user_id, now).await?;
    // The newest chess game the user has not reviewed, whatever its result.
    let review: Option<(Uuid, String)> = sqlx::query_as(
        "select g.id, g.opp_username from games g \
         where g.user_id = $1 and g.rules = 'chess' and g.reviewed_at is null \
         order by g.end_time desc, g.id desc limit 1",
    )
    .bind(user_id)
    .fetch_optional(db)
    .await?;
    let top = habits::get(db, user_id).await?.items.into_iter().next();
    let (lesson, tutorial) = daily_items::lesson(db, user_id, start, top.as_ref()).await?;
    let scenario = daily_items::scenario(db, user_id, start).await?;

    let mut items = Vec::new();
    if has_own {
        items.push(PlanItem {
            kind: "puzzles",
            title: format!("From your games: {due} positions waiting"),
            done: solved,
            // The target follows the waiting positions, capped at PUZZLE_TARGET and at least 1 while shown.
            target: puzzle_target(due),
            href: Some("/puzzles".into()),
            ..Default::default()
        });
    }
    items.extend(lesson);
    items.extend(scenario);
    if let Some((game_id, opponent)) = review {
        items.push(PlanItem {
            kind: "review",
            title: format!("Review your last game vs {opponent}"),
            done: 0,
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

/// The puzzles item's target: the waiting positions, capped at `PUZZLE_TARGET`, and at least 1 while shown.
fn puzzle_target(due: i64) -> i64 {
    due.clamp(1, PUZZLE_TARGET)
}

/// Own puzzles from the newest 100 chess games that are due by SRS now, or never attempted.
async fn own_due(db: &PgPool, user_id: Uuid, now: DateTime<Utc>) -> Result<i64> {
    let due = sqlx::query_scalar(
        "select count(*) from puzzles p where p.user_id = $1 and p.source = 'own' \
         and p.game_id in (select id from games where user_id = $1 and rules = 'chess' \
           order by end_time desc, id desc limit 100) \
         and (exists (select 1 from srs_items s where s.user_id = $1 and s.kind = 'puzzle' \
             and s.item_id = p.id and s.due_at <= $2) \
           or not exists (select 1 from puzzle_attempts a where a.user_id = $1 and a.puzzle_id = p.id))",
    )
    .bind(user_id)
    .bind(now)
    .fetch_one(db)
    .await?;
    Ok(due)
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
    fn puzzle_target_follows_waiting_positions() {
        assert_eq!(puzzle_target(0), 1, "shown with nothing waiting: at least 1");
        assert_eq!(puzzle_target(3), 3, "3 positions waiting shows 0/3");
        assert_eq!(puzzle_target(14), PUZZLE_TARGET, "capped at 10");
    }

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
