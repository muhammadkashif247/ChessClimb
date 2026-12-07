//! Stockfish over UCI: a process pool and a position cache. Scores are from the side to move.
mod cache;
mod pool;
mod uci;

use anyhow::Result;
use sqlx::PgPool;

pub use pool::{EngineUnavailable, EnginePool, Lease};
pub use uci::Uci;

/// The engine's verdict on one position.
#[derive(Debug, Clone, PartialEq, sqlx::FromRow)]
pub struct Eval {
    pub best_uci: String,
    pub cp: Option<i32>,
    pub mate: Option<i32>,
    pub pv_uci: Vec<String>,
}

/// `eval_cached` for work that leases one process per search, so a long analysis never holds the
/// pool. A cache hit takes no lease. No `ucinewgame` is sent: hash entries from other positions are
/// harmless, and `Uci::analyse` restores Skill Level after a `play` on the same process.
pub async fn eval_leased(db: &PgPool, pool: &EnginePool, fen: &str, depth: u32) -> Result<Eval> {
    if let Some(hit) = cache::lookup(db, fen, depth).await? {
        return Ok(hit);
    }
    let eval = {
        let mut lease = pool.lease().await?;
        lease.uci().analyse(fen, depth).await?
    };
    cache::store(db, fen, depth, &eval).await?;
    Ok(eval)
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
