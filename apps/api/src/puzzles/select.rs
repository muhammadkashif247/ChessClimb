//! Puzzle selection for `/puzzles/next` and `/batch` (spec 14 §1). `own` picks the user's own puzzles from
//! their games; `library` picks Lichess puzzles only. Neither source ever returns the other.
use anyhow::Result;
use chrono::{DateTime, Utc};
use serde::Serialize;
use sqlx::PgPool;
use uuid::Uuid;

use super::{
    model::{Puzzle, COLUMNS},
    origin,
};

/// Lichess puzzles are taken within this many rating points of the user's puzzle rating.
const RATING_WINDOW: i32 = 150;

/// The window own puzzles come from: the user's newest 100 standard games (spec 16 §1.1). Needs `$1` = user.
const RECENT: &str = "recent as (select id from games where user_id = $1 and rules = 'chess' \
    order by end_time desc, id desc limit 100)";

/// Which puzzles to pick: the user's own (`source=own`, the default) or the Lichess library.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Source {
    Own,
    Library,
}

impl Source {
    /// Absent or `own` is own, `library` is library. Anything else is not a source.
    pub fn parse(raw: Option<&str>) -> Option<Self> {
        match raw {
            None | Some("own") => Some(Self::Own),
            Some("library") => Some(Self::Library),
            Some(_) => None,
        }
    }
}

/// Picks `n` puzzles from `source`. Returns them with the user's current puzzle rating.
/// `theme` filters own puzzles strictly (an empty list is a valid answer, spec 16 §1.1) and overrides the
/// weakness themes for Lichess puzzles.
pub async fn pick(db: &PgPool, user_id: Uuid, n: usize, theme: Option<&str>, source: Source) -> Result<(Vec<Puzzle>, f32)> {
    let (rating, themes) = rating_and_themes(db, user_id, theme).await?;
    let mut out = match source {
        Source::Own => own_set(db, user_id, n, theme).await?,
        Source::Library => library_set(db, user_id, n, rating, &themes).await?,
    };
    origin::attach(db, &mut out).await?;
    Ok((out, rating))
}

/// The user's own puzzle themes in the window, most common first (contract `GET /puzzles/themes`).
pub async fn own_themes(db: &PgPool, user_id: Uuid) -> Result<Vec<ThemeCount>> {
    let sql = format!(
        "with {RECENT} select t.theme, count(*) as count from puzzles p cross join unnest(p.themes) as t(theme) \
         where p.user_id = $1 and p.source = 'own' and p.game_id in (select id from recent) \
         group by t.theme order by count desc, t.theme"
    );
    Ok(sqlx::query_as::<_, ThemeCount>(&sql).bind(user_id).fetch_all(db).await?)
}

/// A theme and how many of the user's own puzzles carry it.
#[derive(Debug, Serialize, sqlx::FromRow)]
pub struct ThemeCount {
    pub theme: String,
    pub count: i64,
}

/// How many own puzzles are in the window and either SRS-due or never attempted: the `mistakes_due` count
/// on `/progress`. The same predicate as `own_set` with no limit and no theme.
pub async fn own_due_count(db: &PgPool, user_id: Uuid, now: DateTime<Utc>) -> Result<i64> {
    let sql = format!(
        "with {RECENT} select count(*) from puzzles p where p.user_id = $1 and p.source = 'own' \
         and p.game_id in (select id from recent) \
         and (exists (select 1 from srs_items s where s.user_id = $1 and s.kind = 'puzzle' and s.item_id = p.id \
           and s.due_at <= $2) \
           or not exists (select 1 from puzzle_attempts a where a.user_id = $1 and a.puzzle_id = p.id))"
    );
    Ok(sqlx::query_scalar(&sql).bind(user_id).bind(now).fetch_one(db).await?)
}

/// Own puzzles: due first, then never tried, most common theme first, newest game first.
async fn own_set(db: &PgPool, user_id: Uuid, n: usize, theme: Option<&str>) -> Result<Vec<Puzzle>> {
    let mut out = due(db, user_id, n, "own", theme).await?;
    let want = n.saturating_sub(out.len());
    out.extend(own(db, user_id, want, &taken(&out), theme).await?);
    Ok(out)
}

/// Lichess puzzles: due first (half the slots), then near the rating on the weakness themes, then any theme.
async fn library_set(db: &PgPool, user_id: Uuid, n: usize, rating: f32, themes: &[String]) -> Result<Vec<Puzzle>> {
    let mut out = due(db, user_id, n / 2, "lichess", None).await?;
    let center = rating.round() as i32;
    let range = (center - RATING_WINDOW, center + RATING_WINDOW);
    if !themes.is_empty() {
        let want = n.saturating_sub(out.len());
        out.extend(lichess(db, user_id, range, Some(themes), &taken(&out), want).await?);
    }
    let want = n.saturating_sub(out.len());
    out.extend(lichess(db, user_id, range, None, &taken(&out), want).await?);
    Ok(out)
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

/// Due SRS puzzles of `source` (`own` or `lichess`), soonest first, optionally on `theme`.
async fn due(db: &PgPool, user_id: Uuid, limit: usize, source: &str, theme: Option<&str>) -> Result<Vec<Puzzle>> {
    let sql = format!(
        "with {RECENT} select {COLUMNS} from srs_items s join puzzles p on p.id = s.item_id \
         left join games g on g.id = p.game_id \
         where s.user_id = $1 and s.kind = 'puzzle' and s.due_at <= now() and p.source = $3 \
         and (p.source = 'lichess' or p.game_id in (select id from recent)) \
         and ($4::text is null or $4 = any(p.themes)) order by s.due_at limit $2"
    );
    let rows = sqlx::query_as::<_, Puzzle>(&sql)
        .bind(user_id)
        .bind(limit as i64)
        .bind(source)
        .bind(theme.map(str::to_owned))
        .fetch_all(db)
        .await?;
    Ok(rows)
}

/// Own puzzles the user has never attempted, from the newest 100 standard games, optionally on `theme`.
/// Ordered by how many of the user's own puzzles share the puzzle's most common theme (most common first),
/// then newest game first.
async fn own(db: &PgPool, user_id: Uuid, limit: usize, exclude: &[String], theme: Option<&str>) -> Result<Vec<Puzzle>> {
    let sql = format!(
        "with {RECENT}, \
         theme_counts as (select t.theme, count(*) as n from puzzles q cross join unnest(q.themes) as t(theme) \
           where q.user_id = $1 and q.source = 'own' group by t.theme), \
         puzzle_top as (select p2.id, max(tc.n) as top from puzzles p2 cross join unnest(p2.themes) as t(theme) \
           join theme_counts tc on tc.theme = t.theme where p2.user_id = $1 and p2.source = 'own' group by p2.id) \
         select {COLUMNS} from puzzles p left join games g on g.id = p.game_id \
         left join puzzle_top pt on pt.id = p.id \
         where p.user_id = $1 and p.source = 'own' and not (p.id = any($2)) \
         and p.game_id in (select id from recent) \
         and ($4::text is null or $4 = any(p.themes)) \
         and not exists (select 1 from puzzle_attempts a where a.user_id = $1 and a.puzzle_id = p.id) \
         order by pt.top desc nulls last, g.end_time desc nulls last, p.id \
         limit $3"
    );
    let rows = sqlx::query_as::<_, Puzzle>(&sql)
        .bind(user_id)
        .bind(exclude)
        .bind(limit as i64)
        .bind(theme.map(str::to_owned))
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
