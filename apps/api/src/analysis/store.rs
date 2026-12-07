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
    pub moves_uci: Vec<String>,
    pub my_times: Vec<f32>,
    pub my_clocks: Vec<f32>,
}

pub async fn load_game(db: &PgPool, game_id: Uuid) -> Result<Option<GameRow>> {
    let game = sqlx::query_as::<_, GameRow>(
        "select id, color, result, my_result_code, time_control, moves_uci, my_times, my_clocks \
         from games where id = $1",
    )
    .bind(game_id)
    .fetch_optional(db)
    .await?;
    Ok(game)
}

/// Replaces the game's analysis rows and tags, and marks the game `done`, in one transaction.
pub async fn save(db: &PgPool, game_id: Uuid, depth: u32, moves: &[MoveRow], tags: &[Tag]) -> Result<()> {
    let mut tx = db.begin().await?;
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
    sqlx::query("update games set analysis_status = 'done', analysis_depth = $2 where id = $1")
        .bind(game_id)
        .bind(depth as i32)
        .execute(&mut *tx)
        .await?;
    tx.commit().await?;
    Ok(())
}

pub async fn mark_failed(db: &PgPool, game_id: Uuid) -> Result<()> {
    sqlx::query("update games set analysis_status = 'failed' where id = $1")
        .bind(game_id)
        .execute(db)
        .await?;
    Ok(())
}
