//! One month of a sync step: fetch it with no transaction open, then store it in its own short transaction
//! under the sync lock. The month that is last in the round also finishes the round.
use anyhow::Result;

use super::{archives, enter, game, progress::{read, set_progress}, refresh};
use crate::{
    chesscom::ChessComError,
    state::AppState,
    user::{SyncState, User},
};

/// What one month of a step did.
pub enum Outcome {
    /// Another step holds the lock, so nothing was written.
    Busy,
    /// One month stored; the round is still running.
    Stored(SyncState),
    /// The round is finished.
    Finished(SyncState),
}

/// Fetches the next unfinished month and stores it. With no month left, finishes the round.
pub async fn store_next_month(state: &AppState, user: &User) -> Result<Outcome> {
    let (sync, cursor) = read(&state.db, user.id).await?;
    let Some(url) = archives::next_month(&state.db, user.id, &cursor).await? else {
        return finish_round(state, user, &sync, &cursor).await;
    };
    let last = archives::next_month(&state.db, user.id, &url).await?.is_none();
    let month = archives::fetch(state, &state.db, user.id, &user.username, &url).await?;
    // The stats are fetched before the transaction opens, so it never waits on chess.com.
    let stats = if last { Some(state.chesscom.stats(&user.username).await?.unwrap_or_default()) } else { None };
    let Some(mut tx) = enter(state, user.id, Some(&cursor)).await? else {
        return Ok(Outcome::Busy);
    };
    archives::store(&mut tx, user.id, &month).await?;
    game::insert_many(&mut tx, user.id, &month.games).await?;
    let done = sync.months_done + 1;
    let finished = stats.is_some();
    match stats {
        Some(stats) => refresh::finish(&mut tx, user.id, &stats, done, sync.months_total).await?,
        None => set_progress(&mut *tx, user.id, "syncing", done, sync.months_total, &url).await?,
    }
    tx.commit().await?;
    let (sync, _) = read(&state.db, user.id).await?;
    Ok(if finished { Outcome::Finished(sync) } else { Outcome::Stored(sync) })
}

/// Finishes a round whose months are all fetched.
async fn finish_round(state: &AppState, user: &User, sync: &SyncState, cursor: &str) -> Result<Outcome> {
    let stats = state.chesscom.stats(&user.username).await?.unwrap_or_default();
    let Some(mut tx) = enter(state, user.id, Some(cursor)).await? else {
        return Ok(Outcome::Busy);
    };
    refresh::finish(&mut tx, user.id, &stats, sync.months_done, sync.months_total).await?;
    tx.commit().await?;
    let (sync, _) = read(&state.db, user.id).await?;
    Ok(Outcome::Finished(sync))
}

/// True for a chess.com 429 or 5xx, which the client has already retried with backoff.
pub fn is_upstream_limit(err: &anyhow::Error) -> bool {
    matches!(err.downcast_ref::<ChessComError>(), Some(ChessComError::Status(code)) if *code == 429 || *code >= 500)
}
