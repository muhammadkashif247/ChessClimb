//! The last month of a round is in: ratings, the all-games stats, and the analysis queue marks. The stats
//! are fetched by the caller before the transaction opens, so this does no network I/O.
use anyhow::Result;
use sqlx::PgConnection;
use uuid::Uuid;

use super::progress::set_progress;
use crate::analysis::pending::{RANKED, WINDOW};
use crate::chesscom::dto::StatsDoc;

/// Puzzle rating for a user with no game rating yet.
const DEFAULT_PUZZLE_SEED: i32 = 800;

/// Refreshes the ratings, stores the all-games stats, marks the chess games as queued for analysis and
/// sets the round `done`.
pub async fn finish(conn: &mut PgConnection, user_id: Uuid, stats: &StatsDoc, done: i32, total: i32) -> Result<()> {
    let primary = primary_time_class(conn, user_id).await?;
    let game_rating = primary.as_deref().and_then(|c| stats.class_rating(c));
    let has_attempts =
        sqlx::query_scalar::<_, bool>("select exists(select 1 from puzzle_attempts where user_id = $1)")
            .bind(user_id)
            .fetch_one(&mut *conn)
            .await?;
    // Chess.com's tactics rating is not ours to seed from (spec 16 §1.1): with no attempts the puzzle rating
    // starts at the game rating.
    let seed_puzzle = if has_attempts { None } else { Some(game_rating.unwrap_or(DEFAULT_PUZZLE_SEED) as f32) };
    sqlx::query(
        "update users set game_rating = $2, primary_time_class = $3, \
         puzzle_rating = coalesce($4, puzzle_rating), last_synced_at = now() where id = $1",
    )
    .bind(user_id)
    .bind(game_rating)
    .bind(primary)
    .bind(seed_puzzle)
    .execute(&mut *conn)
    .await?;
    set_progress(&mut *conn, user_id, "done", done, total, "").await?;
    crate::stats::compute_and_store(conn, user_id).await?;
    // Only the newest WINDOW chess games are analysed. Pending games past the window are skipped, so a game
    // queued last round that fell out of the window does not stay queued (spec 02).
    sqlx::query(&format!(
        "{RANKED} update games g set analysis_status = case when r.rn > $2 then 'skipped' \
         when g.analysis_status = 'none' then 'queued' else g.analysis_status end \
         from ranked r where g.id = r.id and g.analysis_status in ('none', 'queued', 'failed')"
    ))
    .bind(user_id)
    .bind(WINDOW)
    .execute(&mut *conn)
    .await?;
    Ok(())
}

/// The time class with the most games among the latest 100 chess games.
async fn primary_time_class(conn: &mut PgConnection, user_id: Uuid) -> Result<Option<String>> {
    let class = sqlx::query_scalar::<_, String>(
        "select time_class from (select time_class from games where user_id = $1 and rules = 'chess' \
         order by end_time desc limit 100) recent group by time_class \
         order by count(*) desc, time_class limit 1",
    )
    .bind(user_id)
    .fetch_optional(&mut *conn)
    .await?;
    Ok(class)
}
