//! Where an own puzzle came from (spec 16 §1.2): the user's game, the opponent, the move and what was played.
//! Library puzzles have none.
use std::collections::HashMap;

use anyhow::Result;
use chrono::{DateTime, Utc};
use serde::Serialize;
use sqlx::PgPool;
use uuid::Uuid;

use super::model::Puzzle;

/// A user move at least this good for the user (centipawns, user's view) is a win to convert.
const WIN_CP: i32 = 150;

/// Contract `PuzzleOrigin`. `move_no` is the full-move number of the user's move.
#[derive(Debug, Clone, Serialize, PartialEq)]
pub struct PuzzleOrigin {
    pub game_id: Uuid,
    pub opp_username: String,
    pub end_time: DateTime<Utc>,
    pub color: String,
    pub move_no: i32,
    pub played_san: String,
    pub best_san: String,
    pub cp_before: Option<i32>,
    pub cp_after: Option<i32>,
    pub mate_before: Option<i32>,
    pub mate_after: Option<i32>,
    pub kind: &'static str,
    pub tags: Vec<String>,
}

#[derive(Debug, sqlx::FromRow)]
struct Row {
    id: String,
    game_id: Uuid,
    ply: i32,
    opp_username: String,
    end_time: DateTime<Utc>,
    color: String,
    played_san: String,
    best_san: String,
    cp_before: Option<i32>,
    cp_after: Option<i32>,
    mate_before: Option<i32>,
    mate_after: Option<i32>,
    tags: Vec<String>,
}

const SQL: &str = "select p.id, g.id as game_id, p.ply, g.opp_username, g.end_time, g.color, \
    m.played_san, m.best_san, m.cp_before, m.cp_after, m.mate_before, m.mate_after, \
    array(select t.tag from game_tags t where t.game_id = g.id and t.ply = p.ply) as tags \
    from puzzles p join games g on g.id = p.game_id \
    join move_analysis m on m.game_id = g.id and m.ply = p.ply \
    where p.source = 'own' and p.id = any($1)";

/// `win` when the user's move was clearly good, or had a mate; `save` otherwise.
fn kind(cp_before: Option<i32>, mate_before: Option<i32>) -> &'static str {
    if cp_before.is_some_and(|cp| cp >= WIN_CP) || mate_before.is_some_and(|m| m > 0) {
        "win"
    } else {
        "save"
    }
}

/// Sets `origin` on every own puzzle in `puzzles`. Library puzzles and own puzzles whose game or analysis
/// is gone keep `None`.
pub async fn attach(db: &PgPool, puzzles: &mut [Puzzle]) -> Result<()> {
    let ids: Vec<String> = puzzles.iter().filter(|p| p.source == "own").map(|p| p.id.clone()).collect();
    if ids.is_empty() {
        return Ok(());
    }
    let rows = sqlx::query_as::<_, Row>(SQL).bind(ids).fetch_all(db).await?;
    let by_id: HashMap<String, PuzzleOrigin> = rows
        .into_iter()
        .map(|r| {
            let origin = PuzzleOrigin {
                game_id: r.game_id,
                opp_username: r.opp_username,
                end_time: r.end_time,
                color: r.color,
                move_no: r.ply / 2 + 1,
                played_san: r.played_san,
                best_san: r.best_san,
                kind: kind(r.cp_before, r.mate_before),
                cp_before: r.cp_before,
                cp_after: r.cp_after,
                mate_before: r.mate_before,
                mate_after: r.mate_after,
                tags: r.tags,
            };
            (r.id, origin)
        })
        .collect();
    for p in puzzles.iter_mut() {
        p.origin = by_id.get(&p.id).cloned();
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_clear_edge_or_a_mate_is_a_win_otherwise_a_save() {
        assert_eq!(kind(Some(150), None), "win");
        assert_eq!(kind(Some(149), None), "save");
        assert_eq!(kind(Some(-20), Some(3)), "win");
        assert_eq!(kind(Some(-20), Some(-3)), "save", "a mate against the user is not a win");
        assert_eq!(kind(None, None), "save");
    }
}
