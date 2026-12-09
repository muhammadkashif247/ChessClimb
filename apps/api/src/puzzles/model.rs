//! The `Puzzle` contract shape and the SQL every puzzle query selects.
use serde::Serialize;

use super::origin::PuzzleOrigin;

/// Contract `Puzzle`. `game_url` is set for own puzzles only; `origin` too (null for library puzzles).
#[derive(Debug, Clone, Serialize, sqlx::FromRow)]
pub struct Puzzle {
    pub id: String,
    pub source: String,
    pub fen: String,
    pub moves: Vec<String>,
    pub has_setup: bool,
    pub rating: i32,
    pub themes: Vec<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub game_url: Option<String>,
    /// Filled in after the query by `origin::attach`; never a column.
    #[sqlx(skip)]
    pub origin: Option<PuzzleOrigin>,
}

/// Columns for `Puzzle`. Queries alias the puzzle as `p` and join the game as `g` (own puzzles only).
pub const COLUMNS: &str = "p.id, p.source, p.fen, p.moves, p.has_setup, p.rating, p.themes, g.url as game_url";
