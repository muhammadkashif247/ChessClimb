//! chess.com monthly archives, one month per sync step (spec 09). A month is fetched with no transaction
//! open; storing it is a separate short write under the sync lock. Conditional GETs (ETag, Last-Modified)
//! keep unchanged months cheap. A month before the current UTC month is complete once it is fetched.
use anyhow::{Context, Result};
use chrono::{Datelike, Utc};
use sqlx::{PgConnection, PgExecutor};
use uuid::Uuid;

use super::game::{self, NewGame};
use crate::{
    chesscom::{dto::MonthGame, Conditional, Fetched},
    state::AppState,
};

/// One fetched month, ready to store.
pub struct Month {
    pub url: String,
    pub games: Vec<NewGame>,
    pub cond: Conditional,
    pub complete: bool,
}

/// The player's archive URLs, oldest first. chess.com URLs end in YYYY/MM, so a lexical sort is chronological.
pub async fn urls(state: &AppState, username: &str) -> Result<Vec<String>> {
    let mut urls = state
        .chesscom
        .archives(username)
        .await?
        .with_context(|| format!("chess.com has no player {username}"))?;
    urls.sort();
    Ok(urls)
}

/// Stores the archive rows not seen before, and returns how many months are unfinished.
pub async fn add_months(conn: &mut PgConnection, user_id: Uuid, urls: &[String]) -> Result<i32> {
    for url in urls {
        sqlx::query("insert into archives (user_id, url, complete) values ($1, $2, false) on conflict (user_id, url) do nothing")
            .bind(user_id)
            .bind(url)
            .execute(&mut *conn)
            .await?;
    }
    let left: i64 = sqlx::query_scalar("select count(*) from archives where user_id = $1 and not complete")
        .bind(user_id)
        .fetch_one(&mut *conn)
        .await?;
    Ok(left as i32)
}

/// The round's starting cursor. Every archive URL starts with "https", so this sorts above all of them and
/// the walk begins at the newest month.
pub const START_CURSOR: &str = "zzzz";

/// The next unfinished month before `before`, newest first.
pub async fn next_month(db: impl PgExecutor<'_>, user_id: Uuid, before: &str) -> Result<Option<String>> {
    let url = sqlx::query_scalar(
        "select url from archives where user_id = $1 and not complete and url < $2 order by url desc limit 1",
    )
    .bind(user_id)
    .bind(before)
    .fetch_optional(db)
    .await?;
    Ok(url)
}

/// Fetches one month over the network and parses its games. Nothing is written. An unchanged month
/// (304) comes back with no games and the stored validators.
pub async fn fetch(
    state: &AppState,
    db: impl PgExecutor<'_>,
    user_id: Uuid,
    username: &str,
    url: &str,
) -> Result<Month> {
    let cond = load_cond(db, user_id, url).await?;
    let (games, cond) = match state.chesscom.month(url, &cond).await? {
        Fetched::Modified {
            games,
            etag,
            last_modified,
        } => (build_games(username, &games), Conditional { etag, last_modified }),
        Fetched::NotModified => (Vec::new(), cond),
    };
    Ok(Month {
        url: url.to_string(),
        games,
        cond,
        complete: is_past_month(url),
    })
}

/// Stores the month's archive row: its validators and whether it is complete.
pub async fn store(conn: &mut PgConnection, user_id: Uuid, month: &Month) -> Result<()> {
    sqlx::query(
        "insert into archives (user_id, url, etag, last_modified, fetched_at, complete) \
         values ($1, $2, $3, $4, now(), $5) \
         on conflict (user_id, url) do update set etag = excluded.etag, \
           last_modified = excluded.last_modified, fetched_at = now(), complete = excluded.complete",
    )
    .bind(user_id)
    .bind(&month.url)
    .bind(&month.cond.etag)
    .bind(&month.cond.last_modified)
    .bind(month.complete)
    .execute(&mut *conn)
    .await?;
    Ok(())
}

/// Maps each game to a row. A game that cannot be parsed is logged and skipped.
fn build_games(username: &str, games: &[MonthGame]) -> Vec<NewGame> {
    games
        .iter()
        .filter_map(|g| match game::build(username, g) {
            Ok(new) => Some(new),
            Err(err) => {
                tracing::warn!(error = %err, url = %g.url, "skipping unparseable game");
                None
            }
        })
        .collect()
}

async fn load_cond(db: impl PgExecutor<'_>, user_id: Uuid, url: &str) -> Result<Conditional> {
    let row: Option<(Option<String>, Option<String>)> =
        sqlx::query_as("select etag, last_modified from archives where user_id = $1 and url = $2")
            .bind(user_id)
            .bind(url)
            .fetch_optional(db)
            .await?;
    Ok(row.map_or_else(Conditional::default, |(etag, last_modified)| Conditional {
        etag,
        last_modified,
    }))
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
