//! Own-blunder puzzles (spec 05): one puzzle per user blunder or mistake in the given games.
use anyhow::Result;
use sqlx::PgPool;
use uuid::Uuid;

use super::own_build::{self, Candidate};

/// Rating assumed when the user has no game rating yet.
const DEFAULT_GAME_RATING: i32 = 1000;

const CANDIDATES: &str = "select m.game_id, m.ply, m.fen_before, m.best_uci, m.pv_san, \
    m.win_before::float8 as win_before, m.win_after::float8 as win_after, m.label, \
    array(select t.tag from game_tags t where t.game_id = m.game_id and t.ply = m.ply) as tags \
    from move_analysis m join games g on g.id = m.game_id \
    where g.user_id = $1 and m.game_id = any($2) and m.label in ('mistake', 'blunder')";

/// Creates the own puzzles for the user's `game_ids`. Idempotent: existing ids are left alone.
/// Returns how many were inserted.
pub async fn create_for_games(db: &PgPool, user_id: Uuid, game_ids: &[Uuid]) -> Result<u64> {
    if game_ids.is_empty() {
        return Ok(0);
    }
    let rating: Option<i32> = sqlx::query_scalar("select game_rating from users where id = $1")
        .bind(user_id)
        .fetch_one(db)
        .await?;
    let rating = rating.unwrap_or(DEFAULT_GAME_RATING);
    let rows = sqlx::query_as::<_, Candidate>(CANDIDATES)
        .bind(user_id)
        .bind(game_ids.to_vec())
        .fetch_all(db)
        .await?;
    let mut created = 0;
    for row in rows {
        let Some(p) = own_build::build(&row, rating) else {
            continue;
        };
        created += sqlx::query(
            "insert into puzzles (id, source, fen, moves, has_setup, rating, themes, user_id, game_id, ply) \
             values ($1, 'own', $2, $3, false, $4, $5, $6, $7, $8) on conflict (id) do nothing",
        )
        .bind(&p.id)
        .bind(&p.fen)
        .bind(&p.moves)
        .bind(p.rating)
        .bind(&p.themes)
        .bind(user_id)
        .bind(row.game_id)
        .bind(row.ply)
        .execute(db)
        .await?
        .rows_affected();
    }
    Ok(created)
}
