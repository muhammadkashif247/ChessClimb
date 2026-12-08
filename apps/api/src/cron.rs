//! The daily cron (spec 09): prune expired sessions and verifications, and `auth_attempts` older than a day.
//! It also keeps the free-tier tables small: puzzle attempts older than 90 days, scenario runs left
//! active for over a day, and each user's games outside their newest `WINDOW` chess games (moves, clocks
//! and `move_analysis` go; the game rows and tags stay).
use axum::http::HeaderMap;
use sqlx::PgPool;

use crate::analysis::pending::WINDOW;
use crate::auth::secret::ct_eq;

/// Games per cron run, so a large backlog cannot hit the function timeout. The rest go on the next run.
const PRUNE_BATCH: i64 = 5000;

/// CTE `stale`: up to `PRUNE_BATCH` games outside each user's newest chess games (bind the window as `$1`, the batch as `$2`)
/// that still hold something to drop. Non-chess games are never in the window, so they count as stale too.
/// Pruned games drop out of the set, so every run makes progress.
const STALE: &str = "with ranked as (select id, row_number() over (partition by user_id \
    order by end_time desc, id) as rn from games where rules = 'chess'), \
    stale as (select g.id from games g left join ranked r on r.id = g.id \
    where (r.rn is null or r.rn > $1) and (g.moves_uci is not null or g.my_clocks is not null \
    or g.my_times is not null or g.analysis_status in ('none', 'queued', 'failed') \
    or exists (select 1 from move_analysis m where m.game_id = g.id)) limit $2)";

/// `Authorization: Bearer <CRON_SECRET>`, compared in constant time. An empty secret never matches.
pub fn bearer_ok(headers: &HeaderMap, secret: &str) -> bool {
    if secret.is_empty() {
        return false;
    }
    let expected = format!("Bearer {secret}");
    let given = headers.get("authorization").map(|v| v.as_bytes()).unwrap_or_default();
    ct_eq(given, expected.as_bytes())
}

pub async fn prune(db: &PgPool) -> Result<(), sqlx::Error> {
    sqlx::query("delete from sessions where expires_at < now()").execute(db).await?;
    sqlx::query("delete from verifications where expires_at < now()").execute(db).await?;
    sqlx::query("delete from auth_attempts where window_start < now() - interval '1 day'")
        .execute(db)
        .await?;
    sqlx::query("delete from puzzle_attempts where created_at < now() - interval '90 days'")
        .execute(db)
        .await?;
    sqlx::query("delete from scenario_runs where status = 'active' and created_at < now() - interval '1 day'")
        .execute(db)
        .await?;
    prune_outside_window(db).await
}

/// Drops the heavy data of up to `PRUNE_BATCH` games outside each user's newest window. Pending games there
/// become skipped, so the queue never reads a pruned game. One statement, so the analysis delete and the
/// game update touch the same set of games.
async fn prune_outside_window(db: &PgPool) -> Result<(), sqlx::Error> {
    // ponytail: the newest-100 window keeps ~1.5 MB/user of move_analysis; Phase 5 (summary columns) removes it.
    sqlx::query(&format!(
        "{STALE}, del as (delete from move_analysis m using stale s where m.game_id = s.id) \
         update games g set moves_uci = null, my_clocks = null, my_times = null, \
         analysis_status = case when g.analysis_status in ('none', 'queued', 'failed') then 'skipped' \
         else g.analysis_status end \
         from stale s where g.id = s.id"
    ))
    .bind(WINDOW)
    .bind(PRUNE_BATCH)
    .execute(db)
    .await?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn with_auth(value: &str) -> HeaderMap {
        let mut h = HeaderMap::new();
        h.insert("authorization", value.parse().unwrap());
        h
    }

    #[test]
    fn bearer_must_match_the_secret_exactly() {
        assert!(bearer_ok(&with_auth("Bearer s3"), "s3"));
        assert!(!bearer_ok(&with_auth("Bearer s4"), "s3"));
        assert!(!bearer_ok(&with_auth("s3"), "s3"));
        assert!(!bearer_ok(&HeaderMap::new(), "s3"));
    }

    #[test]
    fn empty_secret_always_refuses() {
        assert!(!bearer_ok(&with_auth("Bearer "), ""));
        assert!(!bearer_ok(&HeaderMap::new(), ""));
    }
}
