use anyhow::Result;
use serde::Serialize;
use sqlx::PgPool;
use uuid::Uuid;

/// Analysis progress: `total` and `done` cover the latest 100 chess games, `background_remaining`
/// the older ones still waiting.
#[derive(Debug, Serialize, PartialEq)]
pub struct AnalysisCounts {
    pub done: i64,
    pub total: i64,
    pub background_remaining: i64,
}

pub async fn analysis_counts(db: &PgPool, user_id: Uuid) -> Result<AnalysisCounts> {
    let (total, done, background_remaining): (i64, i64, i64) = sqlx::query_as(
        "with ranked as (select analysis_status, row_number() over (order by end_time desc) as rn \
           from games where user_id = $1 and rules = 'chess') \
         select count(*) filter (where rn <= 100), \
                count(*) filter (where rn <= 100 and analysis_status = 'done'), \
                count(*) filter (where rn > 100 and analysis_status in ('none', 'queued')) \
         from ranked",
    )
    .bind(user_id)
    .fetch_one(db)
    .await?;
    Ok(AnalysisCounts {
        done,
        total,
        background_remaining,
    })
}
