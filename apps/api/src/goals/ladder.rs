use anyhow::Result;
use chrono::{DateTime, Utc};
use serde::Serialize;
use sqlx::PgPool;
use uuid::Uuid;

const RUNG_STEP: i32 = 100;
/// Rungs shown above the current one.
const NEXT_RUNGS: i32 = 15;

/// The first rung above `rating`: `(floor(rating / 100) + 1) * 100`.
pub fn target(rating: i32) -> i32 {
    (rating.div_euclid(RUNG_STEP) + 1) * RUNG_STEP
}

/// Raises the target one rung at a time while `rating` has reached it. Returns the new target and
/// how many rungs were passed.
pub fn advance(mut target: i32, rating: i32) -> (i32, i32) {
    let mut passed = 0;
    while rating >= target {
        target += RUNG_STEP;
        passed += 1;
    }
    (target, passed)
}

/// Creates the ladder row on the first refresh, and restarts it when the user's primary time class changes.
/// Then advances it. Does nothing until the user has a rating.
pub async fn refresh(db: &PgPool, user_id: Uuid) -> Result<()> {
    let rated: Option<(i32, String)> = sqlx::query_as(
        "select game_rating, primary_time_class from users \
         where id = $1 and game_rating is not null and primary_time_class is not null",
    )
    .bind(user_id)
    .fetch_optional(db)
    .await?;
    let Some((rating, time_class)) = rated else {
        return Ok(());
    };
    sqlx::query(
        "insert into ladder (user_id, time_class, start_rating, target_rating) values ($1, $2, $3, $4) \
         on conflict (user_id) do update set time_class = excluded.time_class, \
           start_rating = excluded.start_rating, target_rating = excluded.target_rating, started_at = now() \
         where ladder.time_class <> excluded.time_class",
    )
    .bind(user_id)
    .bind(&time_class)
    .bind(rating)
    .bind(target(rating))
    .execute(db)
    .await?;
    let current: i32 = sqlx::query_scalar("select target_rating from ladder where user_id = $1")
        .bind(user_id)
        .fetch_one(db)
        .await?;
    let (next, passed) = advance(current, rating);
    if passed > 0 {
        sqlx::query("update ladder set target_rating = $2, started_at = now() where user_id = $1")
            .bind(user_id)
            .bind(next)
            .execute(db)
            .await?;
    }
    Ok(())
}

#[derive(Debug, Serialize, PartialEq)]
pub struct Rung {
    pub rating: i32,
    pub state: &'static str,
}

/// Passed rungs from the rung the user started on, the current target, then the next 15.
pub fn rungs(start_rating: i32, target: i32) -> Vec<Rung> {
    let first = start_rating.div_euclid(RUNG_STEP) * RUNG_STEP;
    let mut out: Vec<Rung> = (first..target)
        .step_by(RUNG_STEP as usize)
        .map(|rating| Rung { rating, state: "passed" })
        .collect();
    out.push(Rung { rating: target, state: "current" });
    out.extend((1..=NEXT_RUNGS).map(|i| Rung { rating: target + i * RUNG_STEP, state: "next" }));
    out
}

/// Contract `GET /v1/ladder`.
#[derive(Debug, Serialize)]
pub struct LadderView {
    pub time_class: String,
    pub rating: Option<i32>,
    pub target: i32,
    pub start_rating: i32,
    pub started_at: DateTime<Utc>,
    pub rungs: Vec<Rung>,
}

#[derive(sqlx::FromRow)]
struct LadderRow {
    time_class: String,
    start_rating: i32,
    target_rating: i32,
    started_at: DateTime<Utc>,
    game_rating: Option<i32>,
}

/// `None` until the first goals refresh has created the ladder row.
pub async fn view(db: &PgPool, user_id: Uuid) -> Result<Option<LadderView>> {
    let row: Option<LadderRow> = sqlx::query_as(
        "select l.time_class, l.start_rating, l.target_rating, l.started_at, u.game_rating \
         from ladder l join users u on u.id = l.user_id where l.user_id = $1",
    )
    .bind(user_id)
    .fetch_optional(db)
    .await?;
    Ok(row.map(|r| LadderView {
        time_class: r.time_class,
        rating: r.game_rating,
        target: r.target_rating,
        start_rating: r.start_rating,
        started_at: r.started_at,
        rungs: rungs(r.start_rating, r.target_rating),
    }))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn target_is_the_next_hundred_above_the_rating() {
        assert_eq!(target(488), 500);
        assert_eq!(target(500), 600);
        assert_eq!(target(99), 100);
    }

    #[test]
    fn advance_moves_one_rung_per_hundred_points() {
        assert_eq!(advance(500, 488), (500, 0));
        assert_eq!(advance(500, 520), (600, 1));
    }

    #[test]
    fn advance_loops_over_several_rungs() {
        assert_eq!(advance(500, 1250), (1300, 8));
    }

    #[test]
    fn rungs_start_at_the_starting_rung_and_show_fifteen_next() {
        let rungs = rungs(488, 600);
        assert_eq!(rungs[0], Rung { rating: 400, state: "passed" });
        assert_eq!(rungs[1], Rung { rating: 500, state: "passed" });
        assert_eq!(rungs[2], Rung { rating: 600, state: "current" });
        assert_eq!(rungs.len(), 2 + 1 + 15);
        assert_eq!(rungs.last().map(|r| r.rating), Some(2100));
        assert!(rungs.last().is_some_and(|r| r.state == "next"));
    }
}
