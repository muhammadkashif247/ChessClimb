//! Spaced repetition, SM-2-lite (spec 05). Shared by puzzles, the safety drill and opening lines.
use anyhow::Result;
use chrono::{DateTime, Duration, Utc};
use sqlx::PgConnection;
use uuid::Uuid;

pub const DEFAULT_EASE: f64 = 2.5;
const MIN_EASE: f64 = 1.3;
/// A pass that schedules further out than this removes the item (learned).
const LEARNED_AFTER_DAYS: f64 = 60.0;

#[derive(Debug, Clone, Copy, PartialEq)]
pub struct Item {
    pub ease: f64,
    pub interval: f64,
    pub reps: i32,
}

impl Default for Item {
    fn default() -> Self {
        Self {
            ease: DEFAULT_EASE,
            interval: 0.0,
            reps: 0,
        }
    }
}

/// The item after one review. `None` means it was passed and learned, so it leaves the queue.
pub fn review(prev: Item, pass: bool) -> Option<Item> {
    if !pass {
        return Some(Item {
            ease: (prev.ease - 0.2).max(MIN_EASE),
            interval: 1.0,
            reps: 0,
        });
    }
    let interval = match prev.reps {
        0 => 1.0,
        1 => 3.0,
        _ => prev.interval * prev.ease,
    };
    if interval > LEARNED_AFTER_DAYS {
        return None;
    }
    Some(Item {
        ease: prev.ease,
        interval,
        reps: prev.reps + 1,
    })
}

/// Records one review of `item_id` and returns when it is next due (`None` when learned).
pub async fn record(
    conn: &mut PgConnection,
    user_id: Uuid,
    kind: &str,
    item_id: &str,
    pass: bool,
) -> Result<Option<DateTime<Utc>>> {
    let prev = sqlx::query_as::<_, (f64, f64, i32)>(
        "select ease::float8, interval_days::float8, reps from srs_items \
         where user_id = $1 and kind = $2 and item_id = $3",
    )
    .bind(user_id)
    .bind(kind)
    .bind(item_id)
    .fetch_optional(&mut *conn)
    .await?
    .map_or_else(Item::default, |(ease, interval, reps)| Item { ease, interval, reps });
    let Some(next) = review(prev, pass) else {
        sqlx::query("delete from srs_items where user_id = $1 and kind = $2 and item_id = $3")
            .bind(user_id)
            .bind(kind)
            .bind(item_id)
            .execute(&mut *conn)
            .await?;
        return Ok(None);
    };
    let due = Utc::now() + Duration::seconds((next.interval * 86_400.0).round() as i64);
    sqlx::query(
        "insert into srs_items (user_id, kind, item_id, ease, interval_days, reps, due_at) \
         values ($1, $2, $3, $4::float4, $5::float4, $6, $7) \
         on conflict (user_id, kind, item_id) do update set ease = excluded.ease, \
           interval_days = excluded.interval_days, reps = excluded.reps, due_at = excluded.due_at",
    )
    .bind(user_id)
    .bind(kind)
    .bind(item_id)
    .bind(next.ease as f32)
    .bind(next.interval as f32)
    .bind(next.reps)
    .bind(due)
    .execute(&mut *conn)
    .await?;
    Ok(Some(due))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_new_item_passed_twice_then_grows_by_ease() {
        let first = review(Item::default(), true).unwrap();
        assert_eq!((first.interval, first.reps), (1.0, 1));
        let second = review(first, true).unwrap();
        assert_eq!((second.interval, second.reps), (3.0, 2));
        let third = review(second, true).unwrap();
        assert!((third.interval - 7.5).abs() < 1e-9);
    }

    #[test]
    fn a_failure_resets_reps_and_lowers_ease_to_a_floor() {
        let mut item = Item {
            ease: 2.5,
            interval: 20.0,
            reps: 4,
        };
        item = review(item, false).unwrap();
        assert_eq!((item.interval, item.reps), (1.0, 0));
        assert!((item.ease - 2.3).abs() < 1e-9);
        for _ in 0..10 {
            item = review(item, false).unwrap();
        }
        assert!((item.ease - MIN_EASE).abs() < 1e-9);
    }

    #[test]
    fn a_pass_beyond_sixty_days_learns_the_item() {
        let item = Item {
            ease: 2.5,
            interval: 30.0,
            reps: 5,
        };
        assert_eq!(review(item, true), None);
        // A failure never learns, whatever the interval was.
        assert!(review(item, false).is_some());
    }
}
