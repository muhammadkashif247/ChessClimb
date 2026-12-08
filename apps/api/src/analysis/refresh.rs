//! The inline refresh (spec 09): the weakness profile, goals, own puzzles and scenarios. Owed when the
//! deep window (latest 100 chess games) has reached 20, 40, 60, 80 or all of its games done since the
//! last refresh. Checked on every submit, so a refresh that failed earlier is retried by the next one.
use anyhow::Result;
use sqlx::PgPool;
use uuid::Uuid;

use super::pending::WINDOW;
use crate::{goals, puzzles, scenarios, state::AppState};

const MILESTONES: [i64; 4] = [20, 40, 60, 80];

/// Whether a refresh is owed. `done` and `total` count the deep window; `since` counts the deep games
/// analysed after the last refresh. Those are the newest `since` done games, so the milestones reached
/// since then lie in `(done - since, done]`. Once every deep game is done, any new one owes a refresh.
pub fn owed(done: i64, total: i64, since: i64) -> bool {
    let before = done - since;
    MILESTONES.iter().any(|&m| before < m && m <= done) || (done == total && since > 0)
}

/// Runs the refresh when one is owed, and reports whether it ran. A failed refresh is logged and stays
/// owed: the stored analysis stands, and the next submit retries.
pub async fn heal(state: &AppState, user_id: Uuid) -> Result<bool> {
    let (done, total, since) = counts(&state.db, user_id).await?;
    if !owed(done, total, since) {
        return Ok(false);
    }
    match run(state, user_id).await {
        Ok(()) => Ok(true),
        Err(err) => {
            tracing::error!(error = %err, %user_id, "inline refresh failed; the next submit retries it");
            Ok(false)
        }
    }
}

async fn run(state: &AppState, user_id: Uuid) -> Result<()> {
    let db = &state.db;
    super::weakness::recompute(db, user_id).await?;
    goals::refresh::run(db, user_id).await?;
    puzzles::training::run(db, user_id).await?;
    scenarios::extract::run(db, user_id).await?;
    // Recorded last, so a failure in any step above leaves the refresh owed.
    sqlx::query("update profiles set refreshed_at = now() where user_id = $1")
        .bind(user_id)
        .execute(db)
        .await?;
    Ok(())
}

/// The deep window's done and total counts, and how many deep done games were analysed after the last
/// refresh (`analysed_at` is null for games analysed before it was recorded, and those never count).
async fn counts(db: &PgPool, user_id: Uuid) -> Result<(i64, i64, i64)> {
    let row = sqlx::query_as(
        "with ranked as (select analysis_status, analysed_at, \
           row_number() over (order by end_time desc, id) as rn from games where user_id = $1 and rules = 'chess') \
         select count(*) filter (where rn <= $2 and analysis_status = 'done'), \
                count(*) filter (where rn <= $2), \
                count(*) filter (where rn <= $2 and analysis_status = 'done' and analysed_at > \
                  coalesce((select refreshed_at from profiles where user_id = $1), '-infinity')) \
         from ranked",
    )
    .bind(user_id)
    .bind(WINDOW)
    .fetch_one(db)
    .await?;
    Ok(row)
}

#[cfg(test)]
mod tests {
    use super::owed;

    #[test]
    fn a_refresh_is_owed_at_each_milestone_and_at_all_done() {
        // Nothing analysed since the last refresh: nothing owed.
        assert!(!owed(0, 0, 0));
        assert!(!owed(15, 15, 0));
        // Games 1 to 19 analysed, no refresh yet: 20 is not reached.
        assert!(!owed(19, 100, 19));
        // The 20th is a milestone.
        assert!(owed(20, 100, 20));
        // Refreshed at 20, then 21 and 39 analysed: no milestone since.
        assert!(!owed(21, 100, 1));
        assert!(!owed(39, 100, 19));
        // The 40th is one.
        assert!(owed(40, 100, 20));
        // Fewer than 20 deep games: the last one (all done) owes a refresh, and only once.
        assert!(owed(15, 15, 15));
        assert!(owed(3, 3, 3));
        // All done and refreshed, then a new deep game is analysed.
        assert!(owed(100, 100, 1));
    }

    #[test]
    fn a_missed_milestone_stays_owed_until_refreshed() {
        // Refresh at 20 failed, so nothing was recorded: 21 analysed games still owe it.
        assert!(owed(21, 100, 21));
        // Refresh at 40 failed after the one at 20 succeeded: 41 games since 20 still owe it.
        assert!(owed(41, 100, 21));
    }
}
