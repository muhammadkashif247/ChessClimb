//! Own-blunder puzzles from the deep window's analysed games. Run by the inline refresh (spec 09).
//! No engine work: the stored labels and principal variations are enough.
use anyhow::Result;
use sqlx::PgPool;
use uuid::Uuid;

use super::own;
use crate::analysis::pending::{RANKED, WINDOW};

pub async fn run(db: &PgPool, user_id: Uuid) -> Result<()> {
    let sql = format!("{RANKED} select id from ranked where rn <= $2 and analysis_status = 'done' order by rn");
    let ids = sqlx::query_scalar::<_, Uuid>(&sql)
        .bind(user_id)
        .bind(WINDOW)
        .fetch_all(db)
        .await?;
    own::create_for_games(db, user_id, &ids).await?;
    Ok(())
}
