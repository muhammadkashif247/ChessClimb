use anyhow::Result;
use sqlx::PgPool;
use uuid::Uuid;

use super::{moves::MoveRow, tags::Tag};

/// The `games` columns the analysis reads.
#[derive(Debug, Clone, sqlx::FromRow)]
pub struct GameRow {
    pub id: Uuid,
    pub color: String,
    pub result: String,
    pub my_result_code: String,
    pub time_control: String,
    /// Null once the game is pruned (outside the newest window); see cron.rs.
    pub moves_uci: Option<Vec<String>>,
    pub my_times: Option<Vec<f32>>,
    pub my_clocks: Option<Vec<f32>>,
    pub analysis_status: String,
}

/// The game, but only when it belongs to `user_id`, is standard chess, and is queued for analysis or
/// already done (a repeat post is a no-op). Anything else reads as None.
pub async fn load_game(db: &PgPool, user_id: Uuid, game_id: Uuid) -> Result<Option<GameRow>> {
    let game = sqlx::query_as::<_, GameRow>(
        "select id, color, result, my_result_code, time_control, moves_uci, my_times, my_clocks, analysis_status \
         from games where id = $1 and user_id = $2 and rules = 'chess' \
         and analysis_status in ('none', 'queued', 'failed', 'done')",
    )
    .bind(game_id)
    .bind(user_id)
    .fetch_optional(db)
    .await?;
    Ok(game)
}

/// Stores the game's analysis rows and tags and marks it `done`, in one transaction. The game row is
/// locked first, so a game already `done` is left alone. Returns false in that case.
pub async fn save(db: &PgPool, game_id: Uuid, moves: &[MoveRow], tags: &[Tag]) -> Result<bool> {
    let mut tx = db.begin().await?;
    let status: Option<String> = sqlx::query_scalar("select analysis_status from games where id = $1 for update")
        .bind(game_id)
        .fetch_optional(&mut *tx)
        .await?;
    if status.as_deref() == Some("done") {
        return Ok(false);
    }
    sqlx::query("delete from move_analysis where game_id = $1")
        .bind(game_id)
        .execute(&mut *tx)
        .await?;
    sqlx::query("delete from game_tags where game_id = $1")
        .bind(game_id)
        .execute(&mut *tx)
        .await?;
    for m in moves {
        sqlx::query(
            "insert into move_analysis (game_id, ply, fen_before, played_uci, played_san, best_uci, best_san, \
             pv_san, cp_before, mate_before, cp_after, mate_after, win_before, win_after, label, time_spent) \
             values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16)",
        )
        .bind(game_id)
        .bind(m.ply)
        .bind(&m.fen_before)
        .bind(&m.played_uci)
        .bind(&m.played_san)
        .bind(&m.best_uci)
        .bind(&m.best_san)
        .bind(&m.pv_san)
        .bind(m.cp_before)
        .bind(m.mate_before)
        .bind(m.cp_after)
        .bind(m.mate_after)
        .bind(m.win_before)
        .bind(m.win_after)
        .bind(m.label.as_str())
        .bind(m.time_spent)
        .execute(&mut *tx)
        .await?;
    }
    for t in tags {
        sqlx::query("insert into game_tags (game_id, tag, ply, detail) values ($1, $2, $3, $4)")
            .bind(game_id)
            .bind(t.tag)
            .bind(t.ply)
            .bind(&t.detail)
            .execute(&mut *tx)
            .await?;
    }
    sqlx::query("update games set analysis_status = 'done', analysed_at = now() where id = $1")
        .bind(game_id)
        .execute(&mut *tx)
        .await?;
    tx.commit().await?;
    Ok(true)
}
