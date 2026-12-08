//! Browser-driven sync (spec 09). `POST /v1/sync/step` fetches chess.com months, one transaction per month.
//! Network I/O runs with no transaction open. Each month's writes run in one short transaction under the
//! user's advisory lock, and only if the round is still where this step read it. The month that is last in
//! the round finishes it. A step keeps fetching months (newest first) until its time budget is spent (spec
//! 15). A failed step records `error` so the client can restart with `start: true`.
mod archives;
pub mod clock;
mod game;
pub mod pgn;
mod progress;
pub mod refresh;
mod step_month;
pub mod status;

use std::time::{Duration, Instant};

use anyhow::Result;
use serde::Serialize;
use sqlx::{PgPool, Postgres, Transaction};
use uuid::Uuid;

use crate::{
    error::AppError,
    state::AppState,
    user::{self, SyncState, User},
};
use progress::{read, set_progress};
use step_month::{is_upstream_limit, store_next_month, Outcome};

/// Contract `POST /sync/step` response.
#[derive(Debug, Serialize)]
pub struct StepView {
    pub sync_state: SyncState,
    pub done: bool,
    pub busy: bool,
}

/// One sync step. `start` begins a round when none is running; a running round simply carries on. A
/// `start` within a minute of a round start, or within five minutes of a finished sync, is ignored and
/// returns the current state. A round that ended in `error` may always restart.
pub async fn step(state: &AppState, user_id: Uuid, start: bool) -> Result<StepView, AppError> {
    let user = user::load(&state.db, user_id).await?.ok_or_else(AppError::unauthorized)?;
    let running = user.sync_state.status == "syncing";
    if !running && !start {
        return Ok(view(user.sync_state, false));
    }
    // A failed round restarts at once; the guard covers idle, done and syncing.
    if !running && start && user.sync_state.status != "error" && progress::recently_started(&state.db, user_id).await? {
        return Ok(view(user.sync_state, false));
    }
    match advance(state, &user, start && !running).await {
        Ok(Some(sync)) => Ok(view(sync, false)),
        // Another step holds the lock: report the state as it is, and let the client retry.
        Ok(None) => Ok(view(read(&state.db, user_id).await?.0, true)),
        Err(err) => {
            tracing::warn!(error = %err, "sync step failed");
            Ok(view(fail(&state.db, user_id).await?, false))
        }
    }
}

fn view(sync_state: SyncState, busy: bool) -> StepView {
    StepView {
        done: sync_state.status != "syncing",
        sync_state,
        busy,
    }
}

/// Runs one step: begins a round if asked, then stores months until the time budget is spent. The first
/// month always runs. None means another step holds the lock before anything was stored.
async fn advance(state: &AppState, user: &User, begin: bool) -> Result<Option<SyncState>> {
    if begin && !begin_round(state, user).await? {
        return Ok(None);
    }
    let budget = Duration::from_millis(state.cfg.sync_step_budget_ms);
    let started = Instant::now();
    let mut slowest = Duration::ZERO;
    let mut stored = 0;
    let mut progress = None;
    loop {
        let month_started = Instant::now();
        let outcome = match store_next_month(state, user).await {
            Ok(outcome) => outcome,
            // Progress was made in this step: keep it, and let the next step retry the month.
            Err(err) if stored > 0 && is_upstream_limit(&err) => {
                tracing::warn!(error = %err, "chess.com pushed back; the step stops here");
                break;
            }
            Err(err) => return Err(err),
        };
        match outcome {
            Outcome::Finished(sync) => return Ok(Some(sync)),
            Outcome::Busy => break,
            Outcome::Stored(sync) => {
                stored += 1;
                slowest = slowest.max(month_started.elapsed());
                progress = Some(sync);
            }
        }
        // Another month only if it should fit: the time so far plus the slowest month so far.
        if started.elapsed() + slowest > budget {
            break;
        }
    }
    Ok(progress)
}

/// Starts a round: lists the months, marks the unfinished ones, and sets `syncing`. False when busy.
async fn begin_round(state: &AppState, user: &User) -> Result<bool> {
    let urls = archives::urls(state, &user.username).await?;
    let Some(mut tx) = enter(state, user.id, None).await? else {
        return Ok(false);
    };
    let total = archives::add_months(&mut tx, user.id, &urls).await?;
    set_progress(&mut *tx, user.id, "syncing", 0, total, archives::START_CURSOR).await?;
    sqlx::query("update users set sync_started_at = now() where id = $1")
        .bind(user.id)
        .execute(&mut *tx)
        .await?;
    tx.commit().await?;
    Ok(true)
}

/// Opens a transaction and takes the user's sync lock. With `expect` set, it also checks the round is
/// still running at that cursor. None when another step holds the lock or the round has moved on; the
/// transaction is then dropped, which rolls it back.
pub(super) async fn enter(
    state: &AppState,
    user_id: Uuid,
    expect: Option<&str>,
) -> Result<Option<Transaction<'static, Postgres>>> {
    let mut tx = state.db.begin().await?;
    if !progress::try_lock(&mut tx, user_id).await? {
        return Ok(None);
    }
    if let Some(cursor) = expect {
        let (sync, now_cursor) = read(&mut *tx, user_id).await?;
        if sync.status != "syncing" || now_cursor != cursor {
            return Ok(None);
        }
    }
    Ok(Some(tx))
}

/// Records `error` on the pool, after the failed step's transaction has been dropped. The next
/// `start: true` begins a new round.
async fn fail(db: &PgPool, user_id: Uuid) -> Result<SyncState> {
    let (sync, _) = read(db, user_id).await?;
    set_progress(db, user_id, "error", sync.months_done, sync.months_total, "").await?;
    Ok(read(db, user_id).await?.0)
}
