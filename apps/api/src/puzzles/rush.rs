//! Timed puzzle rush (spec 13 §3): 40 Lichess puzzles, one per rating band that climbs about 600 to 2400.
//! Records nothing, so it never touches attempts or the rating.
use anyhow::Result;
use sqlx::PgPool;

use super::model::{Puzzle, COLUMNS};

/// Number of puzzles in one run. Band `i` covers ratings `[600 + 45*i, 645 + 45*i)`.
const ITEMS: i32 = 40;

/// One random Lichess puzzle per band, in band order. An empty band is skipped by the lateral join.
pub async fn pick(db: &PgPool) -> Result<Vec<Puzzle>> {
    let sql = format!(
        "select {COLUMNS} from generate_series(0, $1 - 1) as band(i) \
         cross join lateral ( \
           select p.* from puzzles p \
           where p.source = 'lichess' and p.user_id is null \
           and p.rating >= 600 + 45 * band.i and p.rating < 645 + 45 * band.i \
           order by random() limit 1 \
         ) p \
         left join games g on g.id = p.game_id \
         order by band.i"
    );
    let rows = sqlx::query_as::<_, Puzzle>(&sql).bind(ITEMS).fetch_all(db).await?;
    Ok(rows)
}
