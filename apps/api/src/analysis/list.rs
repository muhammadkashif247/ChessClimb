//! `GET /v1/games`: one page of the user's games, newest first, with tags aggregated per game.
use anyhow::Result;
use chrono::{DateTime, Utc};
use serde::Serialize;
use sqlx::PgPool;
use uuid::Uuid;

/// Contract `GameSummary`.
#[derive(Debug, Clone, Serialize, sqlx::FromRow)]
pub struct GameSummary {
    pub id: Uuid,
    pub url: String,
    pub end_time: DateTime<Utc>,
    pub time_class: String,
    pub color: String,
    pub result: String,
    pub my_result_code: String,
    pub my_rating: i32,
    pub opp_username: String,
    pub opp_rating: i32,
    pub opening: Option<String>,
    pub ply_count: i32,
    pub analysis_status: String,
    pub tags: Vec<String>,
    /// Mean per-move accuracy of the user's analysed moves (spec 17); null when none.
    pub accuracy: Option<f64>,
    pub mistakes: i64,
    pub blunders: i64,
    /// The user has opened the review page (`reviewed_at` is set).
    pub reviewed: bool,
}

/// The columns of `GameSummary`, for queries that select from `games g`.
pub const SUMMARY_COLUMNS: &str = "g.id, g.url, g.end_time, g.time_class, g.color, g.result, g.my_result_code, \
    g.my_rating, g.opp_username, g.opp_rating, g.opening, g.ply_count, g.analysis_status, \
    coalesce((select array_agg(distinct t.tag order by t.tag) from game_tags t where t.game_id = g.id), '{}') as tags, \
    (select avg(least(100, greatest(0, 103.1668 * exp(-0.04354 * (m.win_before::float8 - m.win_after::float8)) - 3.1669)))::float8 \
        from move_analysis m where m.game_id = g.id) as accuracy, \
    (select count(*) filter (where m.label = 'mistake') from move_analysis m where m.game_id = g.id) as mistakes, \
    (select count(*) filter (where m.label = 'blunder') from move_analysis m where m.game_id = g.id) as blunders, \
    g.reviewed_at is not null as reviewed";

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Filter {
    All,
    Losses,
    Analysed,
}

impl Filter {
    pub fn parse(value: Option<&str>) -> Option<Self> {
        match value.unwrap_or("all") {
            "all" => Some(Self::All),
            "losses" => Some(Self::Losses),
            "analysed" => Some(Self::Analysed),
            _ => None,
        }
    }

    /// A fixed SQL fragment per filter, so no user text reaches the query.
    fn clause(self) -> &'static str {
        match self {
            Self::All => "",
            Self::Losses => " and g.result = 'loss'",
            Self::Analysed => " and g.analysis_status = 'done'",
        }
    }
}

/// Contract list shape: `{items, page, per_page, total}`.
#[derive(Debug, Serialize)]
pub struct Page<T> {
    pub items: Vec<T>,
    pub page: i64,
    pub per_page: i64,
    pub total: i64,
}

pub async fn page(
    db: &PgPool,
    user_id: Uuid,
    filter: Filter,
    page: i64,
    per_page: i64,
) -> Result<Page<GameSummary>> {
    let clause = filter.clause();
    let items = sqlx::query_as::<_, GameSummary>(&format!(
        "select {SUMMARY_COLUMNS} from games g where g.user_id = $1{clause} \
         order by g.end_time desc, g.id limit $2 offset $3"
    ))
    .bind(user_id)
    .bind(per_page)
    .bind((page - 1) * per_page)
    .fetch_all(db)
    .await?;
    let total = sqlx::query_scalar::<_, i64>(&format!(
        "select count(*) from games g where g.user_id = $1{clause}"
    ))
    .bind(user_id)
    .fetch_one(db)
    .await?;
    Ok(Page {
        items,
        page,
        per_page,
        total,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn filters_parse_and_default_to_all() {
        assert_eq!(Filter::parse(None), Some(Filter::All));
        assert_eq!(Filter::parse(Some("losses")), Some(Filter::Losses));
        assert_eq!(Filter::parse(Some("analysed")), Some(Filter::Analysed));
        assert_eq!(Filter::parse(Some("drop table")), None);
    }
}
