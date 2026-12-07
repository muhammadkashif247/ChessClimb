//! The `Puzzle` contract shape and the SQL every puzzle query selects.
use serde::Serialize;

/// Contract `Puzzle`. `game_url` is set for own puzzles only.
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
}

/// Columns for `Puzzle`. Queries alias the puzzle as `p` and join the game as `g` (own puzzles only).
pub const COLUMNS: &str = "p.id, p.source, p.fen, p.moves, p.has_setup, p.rating, p.themes, g.url as game_url";
