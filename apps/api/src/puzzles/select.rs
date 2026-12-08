//! Puzzle selection for `/puzzles/next` and `/batch` (spec 05): due SRS items first, then own puzzles
//! not yet attempted (about 30%), then Lichess puzzles near the user's rating on the weakness themes,
//! then any Lichess puzzle in range.
use anyhow::Result;
use sqlx::PgPool;
use uuid::Uuid;

use super::model::{Puzzle, COLUMNS};

/// Lichess puzzles are taken within this many rating points of the user's puzzle rating.
const RATING_WINDOW: i32 = 150;

/// Picks `n` puzzles. Returns them with the user's current puzzle rating. `own_only` (`source=own`) returns
/// only own puzzles: due first, then never tried, most recent game first.
pub async fn pick(db: &PgPool, user_id: Uuid, n: usize, theme: Option<&str>, own_only: bool) -> Result<(Vec<Puzzle>, f32)> {
    let (rating, themes) = rating_and_themes(db, user_id, theme).await?;
    if own_only {
        let mut out = due(db, user_id, n, true).await?;
        out.extend(own(db, user_id, n.saturating_sub(out.len()), &taken(&out), true).await?);
        return Ok((out, rating));
    }
    let mut out = due(db, user_id, n / 2, false).await?;
    out.extend(own(db, user_id, n * 3 / 10, &taken(&out), false).await?);
    let center = rating.round() as i32;
    let range = (center - RATING_WINDOW, center + RATING_WINDOW);
    if !themes.is_empty() {
        let want = n.saturating_sub(out.len());
        out.extend(lichess(db, user_id, range, Some(&themes), &taken(&out), want).await?);
    }
    let want = n.saturating_sub(out.len());
    out.extend(lichess(db, user_id, range, None, &taken(&out), want).await?);
    Ok((out, rating))
}

/// The user's puzzle rating and the themes to train: the `theme` override, else the weakness themes.
async fn rating_and_themes(db: &PgPool, user_id: Uuid, theme: Option<&str>) -> Result<(f32, Vec<String>)> {
    let (rating, weakness): (f32, Option<serde_json::Value>) = sqlx::query_as(
        "select u.puzzle_rating, p.weakness->'themes' from users u \
         left join profiles p on p.user_id = u.id where u.id = $1",
    )
    .bind(user_id)
    .fetch_one(db)
    .await?;
    let themes = match theme {
        Some(t) => vec![t.to_string()],
        None => weakness.and_then(|v| serde_json::from_value(v).ok()).unwrap_or_default(),
    };
    Ok((rating, themes))
}

fn taken(puzzles: &[Puzzle]) -> Vec<String> {
    puzzles.iter().map(|p| p.id.clone()).collect()
}

/// Due SRS puzzles, soonest first. `own_only` keeps just the user's own puzzles.
async fn due(db: &PgPool, user_id: Uuid, limit: usize, own_only: bool) -> Result<Vec<Puzzle>> {
    let sql = format!(
        "select {COLUMNS} from srs_items s join puzzles p on p.id = s.item_id \
         left join games g on g.id = p.game_id \
         where s.user_id = $1 and s.kind = 'puzzle' and s.due_at <= now() \
         and (not $3 or p.source = 'own') order by s.due_at limit $2"
    );
    let rows = sqlx::query_as::<_, Puzzle>(&sql)
        .bind(user_id)
        .bind(limit as i64)
        .bind(own_only)
        .fetch_all(db)
        .await?;
    Ok(rows)
}

/// Own puzzles the user has never attempted: in random order, or newest game first when `newest`.
async fn own(db: &PgPool, user_id: Uuid, limit: usize, exclude: &[String], newest: bool) -> Result<Vec<Puzzle>> {
    let order = if newest { "g.end_time desc nulls last, p.id" } else { "random()" };
    let sql = format!(
        "select {COLUMNS} from puzzles p left join games g on g.id = p.game_id \
         where p.user_id = $1 and p.source = 'own' and not (p.id = any($2)) \
         and not exists (select 1 from puzzle_attempts a where a.user_id = $1 and a.puzzle_id = p.id) \
         order by {order} limit $3"
    );
    let rows = sqlx::query_as::<_, Puzzle>(&sql)
        .bind(user_id)
        .bind(exclude)
        .bind(limit as i64)
        .fetch_all(db)
        .await?;
    Ok(rows)
}

/// Lichess puzzles in `range`, optionally on any of `themes`, not attempted in the last 30 days. A random
/// pivot picks the first `limit` rows at or after it on the indexed `rnd` column; if that is not enough,
/// the rows before the pivot fill the rest. Rows in `exclude` never come back.
async fn lichess(
    db: &PgPool,
    user_id: Uuid,
    range: (i32, i32),
    themes: Option<&[String]>,
    exclude: &[String],
    limit: usize,
) -> Result<Vec<Puzzle>> {
    if limit == 0 {
        return Ok(Vec::new());
    }
    let pivot: f32 = rand::random();
    let mut out = lichess_from(db, user_id, range, themes, exclude, limit, pivot, ">=").await?;
    if out.len() < limit {
        let mut skip = exclude.to_vec();
        skip.extend(taken(&out));
        let more = lichess_from(db, user_id, range, themes, &skip, limit - out.len(), pivot, "<").await?;
        out.extend(more);
    }
    Ok(out)
}

/// One `rnd` window of `lichess`: `rnd {op} pivot`, lowest `rnd` first.
#[allow(clippy::too_many_arguments)]
async fn lichess_from(
    db: &PgPool,
    user_id: Uuid,
    range: (i32, i32),
    themes: Option<&[String]>,
    exclude: &[String],
    limit: usize,
    pivot: f32,
    op: &str,
) -> Result<Vec<Puzzle>> {
    let sql = format!(
        "select {COLUMNS} from puzzles p left join games g on g.id = p.game_id \
         where p.source = 'lichess' and p.rating between $2 and $3 \
         and ($4::text[] is null or p.themes && $4::text[]) and not (p.id = any($5)) \
         and not exists (select 1 from puzzle_attempts a where a.user_id = $1 and a.puzzle_id = p.id \
           and a.created_at > now() - interval '30 days') \
         and p.rnd {op} $7 order by p.rnd limit $6"
    );
    let rows = sqlx::query_as::<_, Puzzle>(&sql)
        .bind(user_id)
        .bind(range.0)
        .bind(range.1)
        .bind(themes.map(<[String]>::to_vec))
        .bind(exclude)
        .bind(limit as i64)
        .bind(pivot)
        .fetch_all(db)
        .await?;
    Ok(rows)
}
