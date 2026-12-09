//! Streak (spec 11): UTC days with training activity, counted per week. A streak week has at least
//! `TARGET_DAYS` active days. Weeks start on Monday, as goals do (`goals::week`).
use std::collections::HashMap;

use anyhow::Result;
use chrono::{DateTime, Duration, NaiveDate, Utc};
use serde::Serialize;
use sqlx::PgPool;
use uuid::Uuid;

use crate::goals::week;

/// Active days a week needs to count toward the streak.
pub const TARGET_DAYS: i64 = 3;

#[derive(Debug, Serialize, PartialEq)]
pub struct Streak {
    pub weeks: i64,
    pub days_this_week: i64,
    pub target_days: i64,
    pub active_today: bool,
}

/// Activity grouped by week: the Monday, the distinct active UTC days in it, and its latest instant.
#[derive(Debug, sqlx::FromRow)]
struct WeekRow {
    wk: NaiveDate,
    days: i64,
    last_at: Option<DateTime<Utc>>,
}

/// Training actions: puzzle attempts, completed lessons, finished scenario runs, reviewed games and drill
/// answers (spec 16 §3.5). `date_trunc('week')` gives the Monday.
const ACTIVITY: &str = "with acts as (\
    select created_at as ts from puzzle_attempts where user_id = $1 \
    union all select completed_at from lesson_progress where user_id = $1 and completed_at is not null \
    union all select created_at from scenario_runs where user_id = $1 and status <> 'active' \
    union all select reviewed_at from games where user_id = $1 and reviewed_at is not null \
    union all select answered_at from srs_items where user_id = $1 and kind = 'drill' and answered_at is not null) \
    select date_trunc('week', ts at time zone 'UTC')::date as wk, \
    count(distinct (ts at time zone 'UTC')::date) as days, max(ts) as last_at \
    from acts group by 1";

/// Stored activity: `(week start, active days)` per week, and the latest activity instant.
pub async fn load(db: &PgPool, user_id: Uuid) -> Result<(Vec<(NaiveDate, i64)>, Option<DateTime<Utc>>)> {
    let rows: Vec<WeekRow> = sqlx::query_as(ACTIVITY).bind(user_id).fetch_all(db).await?;
    let last = rows.iter().filter_map(|r| r.last_at).max();
    Ok((rows.iter().map(|r| (r.wk, r.days)).collect(), last))
}

/// The streak as of `today` (UTC). The run counts consecutive streak weeks ending last week. The current
/// week adds 1 once it reaches the target, so the streak never breaks before the week is over.
pub fn compute(weeks: &[(NaiveDate, i64)], today: NaiveDate, active_today: bool) -> Streak {
    let days: HashMap<NaiveDate, i64> = weeks.iter().copied().collect();
    let in_streak = |w: NaiveDate| days.get(&w).is_some_and(|d| *d >= TARGET_DAYS);
    let this_week = week::week_start(today);
    let mut run = 0;
    let mut past = this_week - Duration::days(7);
    while in_streak(past) {
        run += 1;
        past -= Duration::days(7);
    }
    if in_streak(this_week) {
        run += 1;
    }
    Streak {
        weeks: run,
        days_this_week: days.get(&this_week).copied().unwrap_or(0),
        target_days: TARGET_DAYS,
        active_today,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn d(y: i32, m: u32, day: u32) -> NaiveDate {
        NaiveDate::from_ymd_opt(y, m, day).expect("valid date")
    }

    #[test]
    fn current_week_adds_one_once_it_reaches_three_days() {
        let today = d(2026, 12, 9); // Wednesday, week of 2026-12-07
        let prev = d(2026, 11, 30);
        let weeks = [(prev, 4), (d(2026, 11, 23), 3), (d(2026, 12, 7), 2)];
        let s = compute(&weeks, today, true);
        assert_eq!(s.weeks, 2, "two full weeks before this one, this week is short");
        assert_eq!(s.days_this_week, 2);
        let s = compute(&[(d(2026, 12, 7), 3), (prev, 3)], today, false);
        assert_eq!(s.weeks, 2, "last week plus this week's third day");
        assert!(!s.active_today);
    }

    #[test]
    fn a_gap_week_ends_the_run_and_a_short_last_week_is_not_a_break_now() {
        let today = d(2026, 12, 9);
        // Last week has 2 days (not a streak week), so the run is only this week.
        let s = compute(&[(d(2026, 11, 30), 2), (d(2026, 11, 23), 5), (d(2026, 12, 7), 3)], today, true);
        assert_eq!(s.weeks, 1);
        // No activity at all.
        assert_eq!(compute(&[], today, false).weeks, 0);
    }

    #[test]
    fn week_boundary_uses_monday_start() {
        // Sunday 2026-12-13 still belongs to the week of 2026-12-07.
        let s = compute(&[(d(2026, 12, 7), 3)], d(2026, 12, 13), false);
        assert_eq!(s.weeks, 1);
        // Monday 2026-12-14 starts a new week, so last week's run is counted as past.
        let s = compute(&[(d(2026, 12, 7), 3)], d(2026, 12, 14), false);
        assert_eq!(s.weeks, 1);
        assert_eq!(s.days_this_week, 0);
    }
}
