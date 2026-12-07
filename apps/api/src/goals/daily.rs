use anyhow::Result;
use chrono::{DateTime, NaiveTime, Utc};
use serde::Serialize;
use sqlx::PgPool;
use uuid::Uuid;

const PUZZLE_TARGET: i64 = 10;
const PLAY_TARGET: i64 = 2;

/// One row of `GET /v1/plan/today`. Lesson, scenario and tutorial items arrive with W3.
#[derive(Debug, Serialize, PartialEq)]
pub struct PlanItem {
    pub kind: &'static str,
    pub title: String,
    pub done: i64,
    pub target: i64,
    pub href: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub game_id: Option<Uuid>,
}

/// Today's items (UTC day of `now`), computed per request.
pub async fn today(db: &PgPool, user_id: Uuid, now: DateTime<Utc>) -> Result<Vec<PlanItem>> {
    let start = now.date_naive().and_time(NaiveTime::MIN).and_utc();
    let solved: i64 = sqlx::query_scalar(
        "select count(*) from puzzle_attempts where user_id = $1 and solved and created_at >= $2",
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

    let mut items = vec![PlanItem {
        kind: "puzzles",
        title: format!("Solve {PUZZLE_TARGET} puzzles"),
        done: solved,
        target: PUZZLE_TARGET,
        href: "/puzzles".into(),
        game_id: None,
    }];
    if let Some((game_id, opponent, reviewed)) = review {
        items.push(PlanItem {
            kind: "review",
            title: format!("Review your loss vs {opponent}"),
            done: i64::from(reviewed),
            target: 1,
            href: format!("/review/{game_id}"),
            game_id: Some(game_id),
        });
    }
    items.push(PlanItem {
        kind: "play",
        title: format!("Play {PLAY_TARGET} rapid games — use at least 4 minutes"),
        done: played,
        target: PLAY_TARGET,
        href: "https://www.chess.com/play/online".into(),
        game_id: None,
    });
    Ok(items)
}
