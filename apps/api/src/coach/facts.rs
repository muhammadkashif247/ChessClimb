//! The facts an explanation may use, read from the stored analysis of one of the user's moves.
use anyhow::Result;
use serde_json::{json, Value};
use shakmaty::{Color, Position};
use sqlx::PgPool;
use uuid::Uuid;

use super::{board, format, profile};
use crate::{analysis::san::from_fen, lessons::band::band_for};

#[derive(Debug, sqlx::FromRow)]
struct MoveRow {
    fen_before: String,
    played_san: String,
    best_san: String,
    pv_san: Vec<String>,
    cp_before: Option<i32>,
    mate_before: Option<i32>,
    cp_after: Option<i32>,
    mate_after: Option<i32>,
    label: String,
}

/// Everything the explanation prompt and its template may say. Evals are from the user's view.
#[derive(Debug, Clone)]
pub struct MoveFacts {
    pub fen: String,
    pub board: String,
    pub side: &'static str,
    pub move_number: i32,
    pub played_san: String,
    pub best_san: String,
    pub pv_san: Vec<String>,
    pub eval_before: String,
    pub eval_after: String,
    pub label: String,
    pub tags: Vec<String>,
    pub band: String,
}

impl MoveFacts {
    /// The moves the text may mention: played, best and the engine line.
    pub fn allowed(&self) -> Vec<String> {
        let mut out = vec![self.played_san.clone(), self.best_san.clone()];
        out.extend(self.pv_san.iter().cloned());
        out
    }

    pub fn to_json(&self) -> Value {
        json!({
            "fen": self.fen,
            "board_ascii": self.board,
            "side": self.side,
            "move_number": self.move_number,
            "played_san": self.played_san,
            "best_san": self.best_san,
            "pv_san": self.pv_san,
            "eval_before": self.eval_before,
            "eval_after": self.eval_after,
            "label": self.label,
            "tags": self.tags,
            "player_band": self.band,
        })
    }
}

/// The facts for `ply` of the user's game. `None` when the game is not the user's or the ply is not
/// an analysed move of theirs.
pub async fn load(db: &PgPool, user_id: Uuid, game_id: Uuid, ply: i32) -> Result<Option<MoveFacts>> {
    let row = sqlx::query_as::<_, MoveRow>(
        "select ma.fen_before, ma.played_san, ma.best_san, ma.pv_san, ma.cp_before, ma.mate_before, \
         ma.cp_after, ma.mate_after, ma.label \
         from move_analysis ma join games g on g.id = ma.game_id \
         where ma.game_id = $1 and ma.ply = $2 and g.user_id = $3",
    )
    .bind(game_id)
    .bind(ply)
    .bind(user_id)
    .fetch_optional(db)
    .await?;
    let Some(row) = row else {
        return Ok(None);
    };
    let tags = sqlx::query_scalar::<_, String>("select tag from game_tags where game_id = $1 and ply = $2 order by tag")
        .bind(game_id)
        .bind(ply)
        .fetch_all(db)
        .await?;
    let profile = profile::load(db, user_id).await?;
    let pos = from_fen(&row.fen_before)?;
    let side = match pos.turn() {
        Color::White => "white",
        Color::Black => "black",
    };
    let move_number = row.fen_before.split_whitespace().nth(5).and_then(|n| n.parse().ok()).unwrap_or(1);
    Ok(Some(MoveFacts {
        fen: row.fen_before.clone(),
        board: board::ascii(&pos),
        side,
        move_number,
        played_san: row.played_san,
        best_san: row.best_san,
        pv_san: row.pv_san,
        eval_before: format::eval(row.cp_before, row.mate_before),
        eval_after: format::eval(row.cp_after, row.mate_after),
        label: row.label,
        tags,
        band: band_for(profile.rating),
    }))
}
