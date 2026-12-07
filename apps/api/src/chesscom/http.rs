use std::{sync::OnceLock, time::Duration};

use axum::http::{header, HeaderValue};
use tokio::{sync::Mutex, time::Instant};

use super::ChessComError;

const MIN_GAP: Duration = Duration::from_millis(300);
const BACKOFF_SECS: [u64; 3] = [2, 4, 8];

/// Process-wide gate: the time the last request finished. Holding the lock serialises requests.
static GATE: OnceLock<Mutex<Option<Instant>>> = OnceLock::new();

/// Replaces the origin of an absolute chess.com URL with `base`. Relative URLs are joined to `base`.
pub fn rewrite_origin(url: &str, base: &str) -> String {
    let base = base.trim_end_matches('/');
    match url.split_once("://") {
        Some((_, rest)) => {
            let path = rest.find('/').map_or("", |i| &rest[i..]);
            format!("{base}{path}")
        }
        None => format!("{base}{url}"),
    }
}

/// Keeps `url` if it already starts with `base`, otherwise rewrites its origin.
pub fn full_url(url: &str, base: &str) -> String {
    if url.starts_with(base) {
        url.to_string()
    } else {
        rewrite_origin(url, base)
    }
}

/// Sends a GET, waiting at least 300 ms after the previous request. 429 and 5xx back off 2, 4, 8 s
/// and then fail.
pub async fn gated_send(
    client: &reqwest::Client,
    url: &str,
    headers: Vec<(header::HeaderName, HeaderValue)>,
) -> Result<reqwest::Response, ChessComError> {
    let gate = GATE.get_or_init(|| Mutex::new(None));
    let mut last_done = gate.lock().await;
    let mut attempt = 0;
    loop {
        if let Some(done) = *last_done {
            let elapsed = done.elapsed();
            if elapsed < MIN_GAP {
                tokio::time::sleep(MIN_GAP - elapsed).await;
            }
        }
        let mut req = client.get(url);
        for (name, value) in &headers {
            req = req.header(name.clone(), value.clone());
        }
        let resp = req.send().await;
        *last_done = Some(Instant::now());
        let resp = resp?;
        let status = resp.status();
        let retryable = status.as_u16() == 429 || status.is_server_error();
        if !retryable {
            return Ok(resp);
        }
        if attempt == BACKOFF_SECS.len() {
            return Err(ChessComError::Status(status.as_u16()));
        }
        tokio::time::sleep(Duration::from_secs(BACKOFF_SECS[attempt])).await;
        attempt += 1;
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn rewrites_absolute_archive_urls_to_base() {
        let url = "https://api.chess.com/pub/player/kashifrb/games/2023/01";
        assert_eq!(
            rewrite_origin(url, "http://127.0.0.1:9999/"),
            "http://127.0.0.1:9999/pub/player/kashifrb/games/2023/01"
        );
    }

    #[test]
    fn keeps_query_and_joins_relative_paths() {
        assert_eq!(rewrite_origin("https://x.test/a?b=1", "http://m"), "http://m/a?b=1");
        assert_eq!(rewrite_origin("/pub/x", "http://m/"), "http://m/pub/x");
    }
}
