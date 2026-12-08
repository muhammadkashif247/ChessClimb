//! Trend metrics (spec 11): the last N analysed games against the N before. Definitions and tag names
//! match `analysis::weakness` and `analysis::tags`. Counting runs in SQL; Rust only divides.
use anyhow::Result;
use serde::Serialize;
use sqlx::PgPool;
use uuid::Uuid;

use crate::analysis::pending::{RANKED, WINDOW};

/// Fewer analysed games than this and there is no trend.
const MIN_GAMES: i64 = 6;
/// The largest comparison window, in games.
const MAX_WINDOW: i64 = 10;
const LOWER: &str = "lower";
const HIGHER: &str = "higher";

#[derive(Debug, Serialize)]
pub struct Trends {
    pub window: i64,
    pub metrics: Vec<Metric>,
}

#[derive(Debug, Serialize, PartialEq)]
pub struct Metric {
    pub key: &'static str,
    pub recent: f64,
    pub previous: Option<f64>,
    pub better: &'static str,
}

/// Sums over one slice of the sample. `games` counts every game in the slice.
#[derive(Debug, Default, PartialEq, sqlx::FromRow)]
pub struct Totals {
    pub games: i64,
    pub blunders: f64,
    pub hung: f64,
    pub opening_errors: f64,
    pub early_resigns: f64,
    pub chance_games: f64,
    pub won_chances: f64,
    pub time_sum: f64,
    pub time_n: f64,
}

/// N = min(10, floor(analysed / 2)); `None` under 6 analysed games.
pub fn window_size(analysed: i64) -> Option<i64> {
    (analysed >= MIN_GAMES).then(|| MAX_WINDOW.min(analysed / 2))
}

fn ratio(num: f64, den: f64) -> Option<f64> {
    (den > 0.0).then(|| num / den)
}

/// The six trend metrics, in spec order. A metric with no recent data is left out.
pub fn metrics(recent: &Totals, previous: &Totals) -> Vec<Metric> {
    let per_game = |t: &Totals, count: f64| ratio(count, t.games as f64);
    let rows: [(&'static str, &'static str, Option<f64>, Option<f64>); 6] = [
        ("blunders_per_game", LOWER, per_game(recent, recent.blunders), per_game(previous, previous.blunders)),
        ("hung_pieces_per_game", LOWER, per_game(recent, recent.hung), per_game(previous, previous.hung)),
        (
            "opening_errors_per_game",
            LOWER,
            per_game(recent, recent.opening_errors),
            per_game(previous, previous.opening_errors),
        ),
        (
            "avg_seconds_per_move",
            HIGHER,
            ratio(recent.time_sum, recent.time_n),
            ratio(previous.time_sum, previous.time_n),
        ),
        (
            "conversion_rate",
            HIGHER,
            ratio(recent.won_chances, recent.chance_games),
            ratio(previous.won_chances, previous.chance_games),
        ),
        (
            "early_resign_rate",
            LOWER,
            per_game(recent, recent.early_resigns),
            per_game(previous, previous.early_resigns),
        ),
    ];
    rows.into_iter()
        .filter_map(|(key, better, now, before)| {
            Some(Metric { key, recent: now?, previous: before, better })
        })
        .collect()
}

/// The analysed sample, as `analysis::weakness::sample` picks it: the latest `WINDOW` games with status
/// `done`, in the primary time class when that class has any. `rk` is the newest-first rank (1 = newest).
fn sample_cte() -> String {
    format!(
        "{RANKED}, window_games as (select r.id, r.time_class, r.result, g.end_time from ranked r \
         join games g on g.id = r.id where r.rn <= $2 and r.analysis_status = 'done'), \
         sample as (select w.id, w.result, w.end_time, \
         row_number() over (order by w.end_time desc, w.id) as rk from window_games w \
         where w.time_class = (select primary_time_class from users where id = $1) \
         or not exists (select 1 from window_games x where x.time_class = (select primary_time_class from users where id = $1)))"
    )
}

/// How many games the trend sample holds.
pub async fn analysed_games(db: &PgPool, user_id: Uuid) -> Result<i64> {
    let sql = format!("{} select count(*) from sample", sample_cte());
    let n = sqlx::query_scalar::<_, i64>(&sql).bind(user_id).bind(WINDOW).fetch_one(db).await?;
    Ok(n)
}

/// Totals for sample ranks `lo < rk <= hi`.
async fn totals(db: &PgPool, user_id: Uuid, lo: i64, hi: i64) -> Result<Totals> {
    let sql = format!(
        "{cte}, per_game as (select s.result, \
         (select count(*) from move_analysis m where m.game_id = s.id and m.label = 'blunder') as blunders, \
         (select count(*) from game_tags t where t.game_id = s.id and t.tag = 'hung_piece') as hung, \
         (select count(*) from game_tags t where t.game_id = s.id and t.tag = 'opening_error') as opening_errors, \
         (select count(*) from game_tags t where t.game_id = s.id and t.tag = 'early_resign') as early_resigns, \
         exists (select 1 from move_analysis m where m.game_id = s.id and (m.cp_before >= 300 or m.mate_before > 0)) as chance, \
         (select coalesce(sum(m.time_spent), 0) from move_analysis m where m.game_id = s.id) as time_sum, \
         (select count(m.time_spent) from move_analysis m where m.game_id = s.id) as time_n \
         from sample s where s.rk > $3 and s.rk <= $4) \
         select count(*) as games, \
         coalesce(sum(blunders), 0)::float8 as blunders, coalesce(sum(hung), 0)::float8 as hung, \
         coalesce(sum(opening_errors), 0)::float8 as opening_errors, \
         coalesce(sum(early_resigns), 0)::float8 as early_resigns, \
         (count(*) filter (where chance))::float8 as chance_games, \
         (count(*) filter (where chance and result = 'win'))::float8 as won_chances, \
         coalesce(sum(time_sum), 0)::float8 as time_sum, coalesce(sum(time_n), 0)::float8 as time_n \
         from per_game",
        cte = sample_cte()
    );
    let t = sqlx::query_as::<_, Totals>(&sql)
        .bind(user_id)
        .bind(WINDOW)
        .bind(lo)
        .bind(hi)
        .fetch_one(db)
        .await?;
    Ok(t)
}

/// The trends for `analysed` games, or `None` when there are too few.
pub async fn build(db: &PgPool, user_id: Uuid, analysed: i64) -> Result<Option<Trends>> {
    let Some(n) = window_size(analysed) else {
        return Ok(None);
    };
    let recent = totals(db, user_id, 0, n).await?;
    let previous = totals(db, user_id, n, 2 * n).await?;
    Ok(Some(Trends { window: n, metrics: metrics(&recent, &previous) }))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn window_needs_six_games_and_caps_at_ten() {
        assert_eq!(window_size(5), None);
        assert_eq!(window_size(6), Some(3));
        assert_eq!(window_size(7), Some(3));
        assert_eq!(window_size(20), Some(10));
        assert_eq!(window_size(100), Some(10));
    }

    #[test]
    fn metrics_divide_per_game_and_skip_missing_data() {
        let recent = Totals { games: 2, blunders: 1.0, hung: 2.0, time_sum: 8.0, time_n: 2.0, ..Totals::default() };
        let previous = Totals { games: 4, blunders: 4.0, ..Totals::default() };
        let m = metrics(&recent, &previous);
        let find = |k: &str| m.iter().find(|x| x.key == k);
        assert_eq!(find("blunders_per_game"), Some(&Metric { key: "blunders_per_game", recent: 0.5, previous: Some(1.0), better: "lower" }));
        assert_eq!(find("hung_pieces_per_game").map(|x| x.recent), Some(1.0));
        assert_eq!(find("hung_pieces_per_game").map(|x| x.previous), Some(Some(0.0)));
        assert_eq!(find("avg_seconds_per_move").map(|x| x.recent), Some(4.0));
        assert!(find("conversion_rate").is_none(), "no chance games, so no conversion metric");
    }
}
