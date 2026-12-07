use std::{process::Stdio, time::Duration, time::Instant};

use tokio::{
    io::{AsyncBufReadExt, AsyncWriteExt, BufReader},
    process::Command,
    sync::Mutex,
};

const CACHE_FOR: Duration = Duration::from_secs(60);
const PROBE_TIMEOUT: Duration = Duration::from_secs(5);

/// Answers "does STOCKFISH_PATH speak UCI?" for `/healthz`, caching the answer for 60 s.
#[derive(Default)]
pub struct EngineCheck {
    cache: Mutex<Option<(Instant, bool)>>,
}

impl EngineCheck {
    pub async fn ok(&self, path: &str) -> bool {
        let mut cache = self.cache.lock().await;
        if let Some((at, ok)) = *cache {
            if at.elapsed() < CACHE_FOR {
                return ok;
            }
        }
        let ok = probe(path).await;
        *cache = Some((Instant::now(), ok));
        ok
    }
}

/// Starts the engine, sends `uci` and waits for `uciok`.
async fn probe(path: &str) -> bool {
    let Ok(mut child) = Command::new(path)
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::null())
        .kill_on_drop(true)
        .spawn()
    else {
        return false;
    };
    let (Some(mut stdin), Some(stdout)) = (child.stdin.take(), child.stdout.take()) else {
        return false;
    };
    let read_uciok = async {
        if stdin.write_all(b"uci\n").await.is_err() {
            return false;
        }
        let mut lines = BufReader::new(stdout).lines();
        while let Ok(Some(line)) = lines.next_line().await {
            if line.trim() == "uciok" {
                return true;
            }
        }
        false
    };
    let ok = tokio::time::timeout(PROBE_TIMEOUT, read_uciok).await.unwrap_or(false);
    let _ = child.kill().await;
    ok
}
