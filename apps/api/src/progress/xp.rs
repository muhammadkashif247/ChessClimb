//! XP and levels (spec 11). XP only comes from real training. Drill results are not counted yet, because
//! they are stored without a timestamp.
use anyhow::Result;
use serde::Serialize;
use sqlx::PgPool;
use uuid::Uuid;

/// XP per level. `level = total / 200 + 1`.
pub const LEVEL_XP: i64 = 200;

/// Activity counts for XP and the lifetime totals, all in one row.
#[derive(Debug, Default, sqlx::FromRow)]
pub struct Counts {
    pub puzzles_solved: i64,
    pub puzzles_missed: i64,
    pub lessons_done: i64,
    pub scenarios_passed: i64,
    pub scenarios_failed: i64,
    pub games_analysed: i64,
}

#[derive(Debug, Serialize, PartialEq)]
pub struct Xp {
    pub total: i64,
    pub level: i64,
    pub level_xp: i64,
    pub next_level_xp: i64,
}

/// Puzzle solved 10, missed 3, lesson 50, scenario passed 40, failed 15.
pub fn total(c: &Counts) -> i64 {
    c.puzzles_solved * 10 + c.puzzles_missed * 3 + c.lessons_done * 50 + c.scenarios_passed * 40 + c.scenarios_failed * 15
}

pub fn level(total: i64) -> Xp {
    Xp {
        total,
        level: total / LEVEL_XP + 1,
        level_xp: total % LEVEL_XP,
        next_level_xp: LEVEL_XP,
    }
}

pub async fn counts(db: &PgPool, user_id: Uuid) -> Result<Counts> {
    let row = sqlx::query_as::<_, Counts>(
        "select \
         (select count(*) from puzzle_attempts where user_id = $1 and solved) as puzzles_solved, \
         (select count(*) from puzzle_attempts where user_id = $1 and not solved) as puzzles_missed, \
         (select count(*) from lesson_progress where user_id = $1 and completed_at is not null) as lessons_done, \
         (select count(*) from scenario_runs where user_id = $1 and status = 'passed') as scenarios_passed, \
         (select count(*) from scenario_runs where user_id = $1 and status = 'failed') as scenarios_failed, \
         (select count(*) from games where user_id = $1 and rules = 'chess' and analysis_status = 'done') as games_analysed",
    )
    .bind(user_id)
    .fetch_one(db)
    .await?;
    Ok(row)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn each_activity_has_its_xp() {
        let c = Counts { puzzles_solved: 2, puzzles_missed: 1, lessons_done: 1, scenarios_passed: 1, scenarios_failed: 1, ..Counts::default() };
        assert_eq!(total(&c), 20 + 3 + 50 + 40 + 15);
        assert_eq!(total(&Counts::default()), 0);
    }

    #[test]
    fn levels_are_two_hundred_xp_each() {
        assert_eq!(level(0), Xp { total: 0, level: 1, level_xp: 0, next_level_xp: 200 });
        assert_eq!(level(199), Xp { total: 199, level: 1, level_xp: 199, next_level_xp: 200 });
        assert_eq!(level(200), Xp { total: 200, level: 2, level_xp: 0, next_level_xp: 200 });
        assert_eq!(level(613), Xp { total: 613, level: 4, level_xp: 13, next_level_xp: 200 });
    }
}
