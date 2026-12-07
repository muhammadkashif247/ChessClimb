//! Stockfish over UCI: a process pool and a position cache. Scores are from the side to move.
mod cache;
mod pool;
mod uci;

use anyhow::Result;
use sqlx::PgPool;

pub use pool::{EnginePool, Lease};
pub use uci::Uci;

/// The engine's verdict on one position.
#[derive(Debug, Clone, PartialEq, sqlx::FromRow)]
pub struct Eval {
    pub best_uci: String,
    pub cp: Option<i32>,
    pub mate: Option<i32>,
    pub pv_uci: Vec<String>,
}

/// Evaluates `fen` at `depth`, through the cache. A miss runs the engine on `lease` and stores the
/// result, so a deeper cached entry can answer a shallower request.
pub async fn eval_cached(db: &PgPool, lease: &mut Lease, fen: &str, depth: u32) -> Result<Eval> {
    if let Some(hit) = cache::lookup(db, fen, depth).await? {
        return Ok(hit);
    }
    let eval = lease.uci().analyse(fen, depth).await?;
    cache::store(db, fen, depth, &eval).await?;
    Ok(eval)
}
