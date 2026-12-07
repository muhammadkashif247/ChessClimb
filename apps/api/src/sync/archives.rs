use anyhow::{Context, Result};
use chrono::{Datelike, Utc};
use sqlx::PgPool;
use uuid::Uuid;

use super::{game, set_progress};
use crate::{
    chesscom::{dto::MonthGame, Conditional, Fetched},
    state::AppState,
};

/// Fetches each monthly archive and imports its games. Returns (months_done, months_total).
pub async fn sync_months(state: &AppState, user_id: Uuid, username: &str, full: bool) -> Result<(i32, i32)> {
    let mut urls = state
        .chesscom
        .archives(username)
        .await?
        .with_context(|| format!("chess.com has no player {username}"))?;
    // chess.com URLs end in YYYY/MM, so a lexical sort is chronological.
    urls.sort();
    let total = urls.len() as i32;
    let mut done = 0;
    for url in &urls {
        let stored = load(&state.db, user_id, url).await?;
        if !full && stored.as_ref().is_some_and(|s| s.complete) {
            done += 1;
            continue;
        }
        let cond = stored.map(|s| s.cond).unwrap_or_default();
        let complete = is_past_month(url);
        let next = match state.chesscom.month(url, &cond).await? {
            Fetched::Modified {
                games,
                etag,
                last_modified,
            } => {
                import(&state.db, user_id, username, &games).await?;
                Conditional {
                    etag,
                    last_modified,
                }
            }
            Fetched::NotModified => cond,
        };
        save(&state.db, user_id, url, &next, complete).await?;
        done += 1;
        set_progress(&state.db, user_id, "syncing", done, total).await?;
    }
    Ok((done, total))
}

/// Stores each game. A game that cannot be parsed is logged and skipped. A failed insert is an
/// error, so the caller leaves the archive incomplete and the job retries.
async fn import(db: &PgPool, user_id: Uuid, username: &str, games: &[MonthGame]) -> Result<()> {
    for g in games {
        match game::build(username, g) {
            Ok(new) => game::insert(db, user_id, &new)
                .await
                .with_context(|| format!("could not store game {}", g.url))?,
            Err(err) => tracing::warn!(error = %err, url = %g.url, "skipping unparseable game"),
        }
    }
    Ok(())
}

struct Stored {
    cond: Conditional,
    complete: bool,
}

async fn load(db: &PgPool, user_id: Uuid, url: &str) -> Result<Option<Stored>> {
    let row: Option<(Option<String>, Option<String>, bool)> = sqlx::query_as(
        "select etag, last_modified, complete from archives where user_id = $1 and url = $2",
    )
    .bind(user_id)
    .bind(url)
    .fetch_optional(db)
    .await?;
    Ok(row.map(|(etag, last_modified, complete)| Stored {
        cond: Conditional {
            etag,
            last_modified,
        },
        complete,
    }))
}

async fn save(db: &PgPool, user_id: Uuid, url: &str, cond: &Conditional, complete: bool) -> Result<()> {
    sqlx::query(
        "insert into archives (user_id, url, etag, last_modified, fetched_at, complete) \
         values ($1, $2, $3, $4, now(), $5) \
         on conflict (user_id, url) do update set etag = excluded.etag, \
           last_modified = excluded.last_modified, fetched_at = now(), complete = excluded.complete",
    )
    .bind(user_id)
    .bind(url)
    .bind(&cond.etag)
    .bind(&cond.last_modified)
    .bind(complete)
    .execute(db)
    .await?;
    Ok(())
}

/// True when the archive month (from a `.../YYYY/MM` URL) is before the current UTC month.
pub fn is_past_month(url: &str) -> bool {
    let mut parts = url.trim_end_matches('/').rsplit('/');
    let (Some(month), Some(year)) = (parts.next(), parts.next()) else {
        return false;
    };
    let (Ok(y), Ok(m)) = (year.parse::<i32>(), month.parse::<u32>()) else {
        return false;
    };
    let now = Utc::now();
    (y, m) < (now.year(), now.month())
}

#[cfg(test)]
mod tests {
    use chrono::{Datelike, Utc};

    use super::is_past_month;

    #[test]
    fn only_earlier_months_are_complete() {
        assert!(is_past_month("https://api.chess.com/pub/player/a/games/2000/01"));
        let now = Utc::now();
        let current = format!("https://x/pub/player/a/games/{}/{:02}", now.year(), now.month());
        assert!(!is_past_month(&current));
        assert!(!is_past_month("https://x/not-a-month"));
    }
}
