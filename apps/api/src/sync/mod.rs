//! Browser-driven sync (spec 09). `POST /v1/sync/step` fetches one chess.com month per call. Network I/O
//! runs with no transaction open. The writes for a step run in one short transaction under the user's
//! advisory lock, and only if the round is still where this step read it. The call that fetches the last
//! month finishes the round. A failed step records `error` so the client can restart with `start: true`.
mod archives;
pub mod clock;
mod game;
pub mod pgn;
mod progress;
pub mod refresh;
pub mod status;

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

/// Runs one step. None means another step holds the lock, so nothing was written.
async fn advance(state: &AppState, user: &User, begin: bool) -> Result<Option<SyncState>> {
    if begin && !begin_round(state, user).await? {
        return Ok(None);
    }
    let (sync, cursor) = read(&state.db, user.id).await?;
    let Some(url) = archives::next_month(&state.db, user.id, &cursor).await? else {
        return finish_round(state, user, &sync, &cursor).await;
    };
    let last = archives::next_month(&state.db, user.id, &url).await?.is_none();
    let month = archives::fetch(state, &state.db, user.id, &user.username, &url).await?;
    // The stats are fetched before the transaction opens, so it never waits on chess.com.
    let stats = if last { Some(state.chesscom.stats(&user.username).await?.unwrap_or_default()) } else { None };
    let Some(mut tx) = enter(state, user.id, Some(&cursor)).await? else {
        return Ok(None);
    };
    archives::store(&mut tx, user.id, &month).await?;
    game::insert_many(&mut tx, user.id, &month.games).await?;
    let done = sync.months_done + 1;
    match stats {
        Some(stats) => refresh::finish(&mut tx, user.id, &stats, done, sync.months_total).await?,
        None => set_progress(&mut *tx, user.id, "syncing", done, sync.months_total, &url).await?,
    }
    tx.commit().await?;
    Ok(Some(read(&state.db, user.id).await?.0))
}

/// Starts a round: lists the months, marks the unfinished ones, and sets `syncing`. False when busy.
async fn begin_round(state: &AppState, user: &User) -> Result<bool> {
    let urls = archives::urls(state, &user.username).await?;
    let Some(mut tx) = enter(state, user.id, None).await? else {
        return Ok(false);
    };
    let total = archives::add_months(&mut tx, user.id, &urls).await?;
    set_progress(&mut *tx, user.id, "syncing", 0, total, "").await?;
    sqlx::query("update users set sync_started_at = now() where id = $1")
        .bind(user.id)
        .execute(&mut *tx)
        .await?;
    tx.commit().await?;
    Ok(true)
}

/// Finishes a round whose months are all fetched. None when busy or when the round has moved on.
async fn finish_round(state: &AppState, user: &User, sync: &SyncState, cursor: &str) -> Result<Option<SyncState>> {
    let stats = state.chesscom.stats(&user.username).await?.unwrap_or_default();
    let Some(mut tx) = enter(state, user.id, Some(cursor)).await? else {
        return Ok(None);
    };
    refresh::finish(&mut tx, user.id, &stats, sync.months_done, sync.months_total).await?;
    tx.commit().await?;
    Ok(Some(read(&state.db, user.id).await?.0))
}

/// Opens a transaction and takes the user's sync lock. With `expect` set, it also checks the round is
/// still running at that cursor. None when another step holds the lock or the round has moved on; the
/// transaction is then dropped, which rolls it back.
async fn enter(state: &AppState, user_id: Uuid, expect: Option<&str>) -> Result<Option<Transaction<'static, Postgres>>> {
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
