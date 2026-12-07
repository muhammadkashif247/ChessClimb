use std::{
    sync::{Arc, Mutex},
    time::Duration,
};

use anyhow::{Context, Result};
use axum::http::StatusCode;
use tokio::sync::{OwnedSemaphorePermit, Semaphore};

use super::uci::Uci;
use crate::error::AppError;

/// How long a request a user is waiting on queues for a free process before it gets 503 `engine_busy`.
pub const INTERACTIVE_WAIT: Duration = Duration::from_secs(10);

/// Marks a lease error as "no engine process could start". Analysis jobs retry on this later rather
/// than marking a game failed.
#[derive(Debug)]
pub struct EngineUnavailable;

impl std::fmt::Display for EngineUnavailable {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.write_str("engine process unavailable")
    }
}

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
            None => Uci::spawn(&self.path).await.context(EngineUnavailable)?,
        };
        Ok(Lease {
            uci: Some(uci),
            idle: self.idle.clone(),
            _permit: permit,
        })
    }

    /// `lease` for a request a user is waiting on: gives up after `INTERACTIVE_WAIT` with 503 `engine_busy`.
    /// Jobs keep using `lease`, which waits as long as it takes.
    pub async fn lease_interactive(&self) -> Result<Lease, AppError> {
        match tokio::time::timeout(INTERACTIVE_WAIT, self.lease()).await {
            Ok(lease) => Ok(lease?),
            Err(_) => Err(AppError::api(
                StatusCode::SERVICE_UNAVAILABLE,
                "engine_busy",
                "The chess engine is busy. Try again in a moment.",
            )),
        }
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

#[cfg(test)]
mod tests {
    use super::*;

    #[tokio::test]
    async fn interactive_lease_answers_engine_busy_when_every_process_is_taken() {
        let pool = EnginePool::new("/nonexistent/stockfish", 1);
        // Hold the only permit, as a running job would.
        let _busy = pool.slots.clone().acquire_owned().await.expect("permit");
        match pool.lease_interactive().await {
            Err(AppError::Api { code, .. }) => assert_eq!(code, "engine_busy"),
            other => panic!("expected engine_busy, got {:?}", other.map(|_| ())),
        }
    }
}
