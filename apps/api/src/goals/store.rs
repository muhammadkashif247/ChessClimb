use anyhow::Result;
use chrono::NaiveDate;
use serde::{Deserialize, Serialize};
use serde_json::Value;
use sqlx::PgPool;
use uuid::Uuid;

use super::{catalog, progress, week};

/// A stored goal as the API shows it.
#[derive(Debug, Serialize)]
pub struct GoalView {
    pub id: Uuid,
    pub kind: String,
    pub title: String,
    pub progress: i32,
    pub target: i32,
    pub status: String,
}

/// Contract `GET /v1/goals`.
#[derive(Debug, Serialize)]
pub struct WeekGoals {
    pub week_start: NaiveDate,
    pub goals: Vec<GoalView>,
}

#[derive(sqlx::FromRow)]
struct GoalRow {
    id: Uuid,
    kind: String,
    params: Value,
    title: String,
    target: i32,
    status: String,
}

#[derive(Deserialize)]
struct WeaknessDoc {
    #[serde(default)]
    top: Vec<WeaknessKey>,
}

#[derive(Deserialize)]
struct WeaknessKey {
    key: String,
}

/// Weakness keys from `profiles.weakness.top`, in rank order. Empty when there is no profile.
async fn top_keys(db: &PgPool, user_id: Uuid) -> Result<Vec<String>> {
    let weakness: Option<Value> = sqlx::query_scalar("select weakness from profiles where user_id = $1")
        .bind(user_id)
        .fetch_optional(db)
        .await?;
    let doc = weakness.and_then(|w| serde_json::from_value::<WeaknessDoc>(w).ok());
    Ok(doc.map(|d| d.top.into_iter().map(|k| k.key).collect()).unwrap_or_default())
}

/// Creates the week's goals once. Older active goals are expired first. Returns `false` when the week
/// already has goals.
pub async fn ensure_week(db: &PgPool, user_id: Uuid, week_start: NaiveDate) -> Result<bool> {
    let exists: bool = sqlx::query_scalar("select exists(select 1 from goals where user_id = $1 and week_start = $2)")
        .bind(user_id)
        .bind(week_start)
        .fetch_one(db)
        .await?;
    if exists {
        return Ok(false);
    }
    let top = top_keys(db, user_id).await?;
    let time_control: Option<String> = sqlx::query_scalar(
        "select time_control from games where user_id = $1 and rules = 'chess' order by end_time desc limit 1",
    )
    .bind(user_id)
    .fetch_optional(db)
    .await?;
    let time_control = time_control.unwrap_or_else(|| "600".to_string());
    let picks = catalog::pick(&top, week_start, &time_control, catalog::repertoire_ready());

    let mut tx = db.begin().await?;
    sqlx::query("update goals set status = 'expired' where user_id = $1 and status = 'active' and week_start < $2")
        .bind(user_id)
        .bind(week_start)
        .execute(&mut *tx)
        .await?;
    for goal in picks {
        sqlx::query(
            "insert into goals (user_id, week_start, kind, params, title, target) \
             values ($1, $2, $3, $4, $5, $6)",
        )
        .bind(user_id)
        .bind(week_start)
        .bind(goal.kind)
        .bind(goal.params)
        .bind(goal.title)
        .bind(goal.target)
        .execute(&mut *tx)
        .await?;
    }
    tx.commit().await?;
    Ok(true)
}

/// Recomputes progress for the week's goals, stores it, and returns them. A goal is `done` once its
/// progress reaches the target.
pub async fn recompute(db: &PgPool, user_id: Uuid, week_start: NaiveDate) -> Result<WeekGoals> {
    let rows: Vec<GoalRow> = sqlx::query_as(
        "select id, kind, params, title, target, status from goals \
         where user_id = $1 and week_start = $2 order by kind, id",
    )
    .bind(user_id)
    .bind(week_start)
    .fetch_all(db)
    .await?;
    let bounds = week::bounds(week_start);
    // The ladder's time class, else the user's primary one. Game goals count only this class.
    let time_class: Option<String> = sqlx::query_scalar(
        "select coalesce((select time_class from ladder where user_id = $1), \
         (select primary_time_class from users where id = $1))",
    )
    .bind(user_id)
    .fetch_one(db)
    .await?;
    let time_class = time_class.unwrap_or_default();
    let mut goals = Vec::with_capacity(rows.len());
    for row in rows {
        let progress = progress::measure(db, user_id, &time_class, &row.kind, &row.params, bounds).await?;
        let status = if row.status == "done" || progress >= row.target { "done" } else { "active" };
        sqlx::query("update goals set progress = $2, status = $3 where id = $1")
            .bind(row.id)
            .bind(progress)
            .bind(status)
            .execute(db)
            .await?;
        goals.push(GoalView {
            id: row.id,
            kind: row.kind,
            title: row.title,
            progress: progress.min(row.target),
            target: row.target,
            status: status.to_string(),
        });
    }
    Ok(WeekGoals { week_start, goals })
}
