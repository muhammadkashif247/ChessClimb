//! Puzzle selection for `/puzzles/next` and `/batch` (spec 05): due SRS items first, then own puzzles
//! not yet attempted (about 30%), then Lichess puzzles near the user's rating on the weakness themes,
//! then any Lichess puzzle in range.
use anyhow::Result;
use sqlx::PgPool;
use uuid::Uuid;

use super::model::{Puzzle, COLUMNS};

/// Lichess puzzles are taken within this many rating points of the user's puzzle rating.
const RATING_WINDOW: i32 = 150;

/// Picks `n` puzzles. Returns them with the user's current puzzle rating.
pub async fn pick(db: &PgPool, user_id: Uuid, n: usize, theme: Option<&str>) -> Result<(Vec<Puzzle>, f32)> {
    let (rating, themes) = rating_and_themes(db, user_id, theme).await?;
    let mut out = due(db, user_id, n / 2).await?;
    out.extend(own(db, user_id, n * 3 / 10, &taken(&out)).await?);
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

/// Due SRS puzzles, soonest first.
async fn due(db: &PgPool, user_id: Uuid, limit: usize) -> Result<Vec<Puzzle>> {
    let sql = format!(
        "select {COLUMNS} from srs_items s join puzzles p on p.id = s.item_id \
         left join games g on g.id = p.game_id \
         where s.user_id = $1 and s.kind = 'puzzle' and s.due_at <= now() order by s.due_at limit $2"
    );
    let rows = sqlx::query_as::<_, Puzzle>(&sql)
        .bind(user_id)
        .bind(limit as i64)
        .fetch_all(db)
        .await?;
    Ok(rows)
}

/// Own puzzles the user has never attempted, in random order.
async fn own(db: &PgPool, user_id: Uuid, limit: usize, exclude: &[String]) -> Result<Vec<Puzzle>> {
    let sql = format!(
        "select {COLUMNS} from puzzles p left join games g on g.id = p.game_id \
         where p.user_id = $1 and p.source = 'own' and not (p.id = any($2)) \
         and not exists (select 1 from puzzle_attempts a where a.user_id = $1 and a.puzzle_id = p.id) \
         order by random() limit $3"
    );
    let rows = sqlx::query_as::<_, Puzzle>(&sql)
        .bind(user_id)
        .bind(exclude)
        .bind(limit as i64)
        .fetch_all(db)
        .await?;
    Ok(rows)
}

/// Lichess puzzles in `range`, optionally on any of `themes`, not attempted in the last 30 days.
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
    let sql = format!(
        "select {COLUMNS} from puzzles p left join games g on g.id = p.game_id \
         where p.source = 'lichess' and p.rating between $2 and $3 \
         and ($4::text[] is null or p.themes && $4::text[]) and not (p.id = any($5)) \
         and not exists (select 1 from puzzle_attempts a where a.user_id = $1 and a.puzzle_id = p.id \
           and a.created_at > now() - interval '30 days') \
         order by random() limit $6"
    );
    let rows = sqlx::query_as::<_, Puzzle>(&sql)
        .bind(user_id)
        .bind(range.0)
        .bind(range.1)
        .bind(themes.map(<[String]>::to_vec))
        .bind(exclude)
        .bind(limit as i64)
        .fetch_all(db)
        .await?;
    Ok(rows)
}
