use chrono::{DateTime, Datelike, Duration, NaiveDate, NaiveTime, Utc};

/// The Monday (UTC) on or before `date`. Weeks run Monday 00:00 UTC to the next Monday.
pub fn week_start(date: NaiveDate) -> NaiveDate {
    date - Duration::days(i64::from(date.weekday().num_days_from_monday()))
}

/// `[start, end)` of the week as UTC instants.
pub fn bounds(week: NaiveDate) -> (DateTime<Utc>, DateTime<Utc>) {
    let start = week.and_time(NaiveTime::MIN).and_utc();
    (start, start + Duration::days(7))
}

/// Even ISO weeks get `scenarios_passed`, odd weeks get `lessons_completed`.
pub fn is_even_iso_week(week: NaiveDate) -> bool {
    week.iso_week().week().is_multiple_of(2)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn d(y: i32, m: u32, day: u32) -> NaiveDate {
        NaiveDate::from_ymd_opt(y, m, day).expect("valid date")
    }

    #[test]
    fn week_start_is_the_monday_on_or_before() {
        assert_eq!(week_start(d(2026, 12, 7)), d(2026, 12, 7)); // Monday maps to itself
        assert_eq!(week_start(d(2026, 12, 13)), d(2026, 12, 7)); // Sunday ends the week
        assert_eq!(week_start(d(2026, 12, 8)), d(2026, 12, 7)); // Tuesday
        assert_eq!(week_start(d(2026, 12, 6)), d(2026, 11, 30)); // Sunday before belongs to the old week
        assert_eq!(week_start(d(2026, 1, 1)), d(2025, 12, 29)); // year boundary
    }

    #[test]
    fn bounds_span_seven_days_from_monday_midnight() {
        let (from, to) = bounds(d(2026, 12, 7));
        assert_eq!(from.to_rfc3339(), "2026-12-07T00:00:00+00:00");
        assert_eq!(to.to_rfc3339(), "2026-12-14T00:00:00+00:00");
    }

    #[test]
    fn iso_week_parity_alternates_between_weeks() {
        assert!(is_even_iso_week(d(2026, 1, 5))); // ISO week 2
        assert!(!is_even_iso_week(d(2026, 1, 12))); // ISO week 3
        assert!(is_even_iso_week(week_start(d(2026, 1, 5))));
    }
}
