//! The engine's verdict on one position, as the browser posts it (spec 09).
use serde::{Deserialize, Serialize};

/// Raw UCI score from the side to move's view. `best_uci` is empty for terminal positions.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Eval {
    pub best_uci: String,
    pub cp: Option<i32>,
    pub mate: Option<i32>,
    pub pv_uci: Vec<String>,
}
