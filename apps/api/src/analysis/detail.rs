//! `GET /v1/games/{id}`: one game with its SAN moves and the user's move analysis. Marks it reviewed.
use anyhow::Result;
use serde::Serialize;
use sqlx::PgPool;
use uuid::Uuid;

use super::{
    list::{GameSummary, SUMMARY_COLUMNS},
    san,
};

/// Contract `MoveAnalysis`: one of the user's moves. Scores are from the user's point of view.
#[derive(Debug, Serialize, sqlx::FromRow)]
pub struct MoveAnalysis {
    pub ply: i32,
    pub played_san: String,
    pub best_san: String,
    pub pv_san: Vec<String>,
    pub cp_before: Option<i32>,
    pub mate_before: Option<i32>,
    pub cp_after: Option<i32>,
    pub mate_after: Option<i32>,
    pub win_before: f64,
    pub win_after: f64,
    pub label: String,
    pub time_spent: Option<f32>,
}

/// Contract `GameDetail` = `GameSummary` plus the moves, clocks and analysis.
#[derive(Debug, Serialize)]
pub struct GameDetail {
    #[serde(flatten)]
    pub summary: GameSummary,
    pub moves_uci: Vec<String>,
    pub moves_san: Vec<String>,
    pub start_fen: &'static str,
    pub my_clocks: Vec<f32>,
    pub analysis: Vec<MoveAnalysis>,
}

#[derive(sqlx::FromRow)]
struct DetailRow {
    #[sqlx(flatten)]
    summary: GameSummary,
    moves_uci: Option<Vec<String>>,
    my_clocks: Option<Vec<f32>>,
}

/// The game, or None when it does not exist or belongs to another user.
pub async fn load(db: &PgPool, user_id: Uuid, game_id: Uuid) -> Result<Option<GameDetail>> {
    let sql = format!("select {SUMMARY_COLUMNS}, g.moves_uci, g.my_clocks from games g where g.id = $1 and g.user_id = $2");
    let Some(row) = sqlx::query_as::<_, DetailRow>(&sql)
        .bind(game_id)
        .bind(user_id)
        .fetch_optional(db)
        .await?
    else {
        return Ok(None);
    };
    sqlx::query("update games set reviewed_at = coalesce(reviewed_at, now()) where id = $1")
        .bind(game_id)
        .execute(db)
        .await?;
    // A pruned game has no moves: it shows an empty move list and no analysis.
    let moves_uci = row.moves_uci.unwrap_or_default();
    let positions = san::replay(&moves_uci)?;
    let moves_san = moves_uci
        .iter()
        .enumerate()
        .map(|(ply, uci)| san::san_of(&positions[ply], uci))
        .collect::<Result<Vec<_>>>()?;
    let analysis = sqlx::query_as::<_, MoveAnalysis>(
        "select ply, played_san, best_san, pv_san, cp_before, mate_before, cp_after, mate_after, \
         win_before::float8 as win_before, win_after::float8 as win_after, label, time_spent \
         from move_analysis where game_id = $1 order by ply",
    )
    .bind(game_id)
    .fetch_all(db)
    .await?;
    Ok(Some(GameDetail {
        summary: row.summary,
        moves_uci,
        moves_san,
        start_fen: san::START_FEN,
        my_clocks: row.my_clocks.unwrap_or_default(),
        analysis,
    }))
}
