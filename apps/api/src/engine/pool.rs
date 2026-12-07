use std::sync::{Arc, Mutex};

use anyhow::{Context, Result};
use tokio::sync::{OwnedSemaphorePermit, Semaphore};

use super::uci::Uci;

/// `ENGINE_POOL_SIZE` Stockfish processes behind a semaphore. Processes start on first use and are
/// reused; a process that failed or was cancelled is dropped, and the next lease starts a new one.
/// Cloning shares the same pool.
#[derive(Clone)]
pub struct EnginePool {
    path: Arc<str>,
    slots: Arc<Semaphore>,
    idle: Arc<Mutex<Vec<Uci>>>,
}

impl EnginePool {
    pub fn new(path: &str, size: usize) -> Self {
        Self {
            path: path.into(),
            slots: Arc::new(Semaphore::new(size.max(1))),
            idle: Arc::new(Mutex::new(Vec::new())),
        }
    }

    /// Waits for a free process. The lease returns it to the pool when dropped.
    pub async fn lease(&self) -> Result<Lease> {
        let permit = self.slots.clone().acquire_owned().await.context("engine pool closed")?;
        let reused = self.idle.lock().expect("engine pool lock").pop();
        let uci = match reused {
            Some(uci) => uci,
            None => Uci::spawn(&self.path).await?,
        };
        Ok(Lease {
            uci: Some(uci),
            idle: self.idle.clone(),
            _permit: permit,
        })
    }
}

/// Exclusive use of one Stockfish process.
pub struct Lease {
    uci: Option<Uci>,
    idle: Arc<Mutex<Vec<Uci>>>,
    _permit: OwnedSemaphorePermit,
}

impl Lease {
    /// The process behind this lease. It is always present until the lease is dropped.
    pub fn uci(&mut self) -> &mut Uci {
        self.uci.as_mut().expect("lease holds an engine until dropped")
    }
}

impl Drop for Lease {
    fn drop(&mut self) {
        if let Some(uci) = self.uci.take() {
            if uci.is_reusable() {
                self.idle.lock().expect("engine pool lock").push(uci);
            }
        }
    }
}
