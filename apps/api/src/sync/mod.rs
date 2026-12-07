mod archives;
pub mod clock;
mod game;
pub mod pgn;
mod refresh;
pub mod status;

use anyhow::Result;
use sqlx::PgPool;
use uuid::Uuid;

use crate::state::AppState;

/// Downloads every monthly archive, oldest first, and stores all games (spec 01).
pub async fn sync_full(state: &AppState, user_id: Uuid) -> Result<()> {
    run(state, user_id, true).await
}

/// Same as `sync_full`, but skips archives already marked complete.
pub async fn sync_incremental(state: &AppState, user_id: Uuid) -> Result<()> {
    run(state, user_id, false).await
}

async fn run(state: &AppState, user_id: Uuid, full: bool) -> Result<()> {
    let Some(username) = sqlx::query_scalar::<_, String>("select username from users where id = $1")
        .bind(user_id)
        .fetch_optional(&state.db)
        .await?
    else {
        return Ok(());
    };
    set_progress(&state.db, user_id, "syncing", 0, 0).await?;
    match archives::sync_months(state, user_id, &username, full).await {
        Ok((done, total)) => refresh::finish(state, user_id, &username, (done, total)).await,
        Err(err) => {
            set_progress(&state.db, user_id, "error", 0, 0).await?;
            Err(err)
        }
    }
}

/// Writes `users.sync_state` with the current game count.
pub async fn set_progress(db: &PgPool, user_id: Uuid, status: &str, done: i32, total: i32) -> Result<()> {
    sqlx::query(
        "update users set sync_state = jsonb_build_object('status', $2::text, 'months_done', $3::int, \
         'months_total', $4::int, 'games_total', (select count(*) from games where user_id = $1)) \
         where id = $1",
    )
    .bind(user_id)
    .bind(status)
    .bind(done)
    .bind(total)
    .execute(db)
    .await?;
    Ok(())
}
