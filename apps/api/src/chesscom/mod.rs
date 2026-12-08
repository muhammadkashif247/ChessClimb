mod http;

pub mod dto;

use axum::http::{header, HeaderValue};
use reqwest::StatusCode;

use dto::{ArchivesDoc, MonthDoc, MonthGame, Profile, StatsDoc};
pub use http::rewrite_origin;

#[derive(Debug, thiserror::Error)]
pub enum ChessComError {
    #[error("chess.com request failed: {0}")]
    Request(#[from] reqwest::Error),
    #[error("chess.com returned status {0}")]
    Status(u16),
}

/// Cache validators stored per archive month.
#[derive(Debug, Clone, Default)]
pub struct Conditional {
    pub etag: Option<String>,
    pub last_modified: Option<String>,
}

#[derive(Debug)]
pub enum Fetched {
    /// 200 (or 404, which carries no games).
    Modified {
        games: Vec<MonthGame>,
        etag: Option<String>,
        last_modified: Option<String>,
    },
    /// 304: the stored copy is still current.
    NotModified,
}

/// chess.com public API client. All requests are serial process-wide (see `http`).
#[derive(Clone)]
pub struct ChessComClient {
    http: reqwest::Client,
    base_url: String,
}

impl ChessComClient {
    pub fn new(base_url: &str, user_agent: &str) -> Self {
        let http = reqwest::Client::builder()
            .user_agent(user_agent)
            .timeout(std::time::Duration::from_secs(30))
            .build()
            .expect("reqwest client with rustls");
        Self {
            http,
            base_url: base_url.trim_end_matches('/').to_string(),
        }
    }

    /// `fresh` sends `Cache-Control: no-cache` and a unique `ts` query, because chess.com's CDN ignores
    /// the header and serves a stale copy of the bare path.
    pub async fn profile(&self, username: &str, fresh: bool) -> Result<Option<Profile>, ChessComError> {
        let now_ms = chrono::Utc::now().timestamp_millis();
        let url = profile_url(&self.base_url, username, fresh, now_ms);
        let headers = if fresh {
            vec![(header::CACHE_CONTROL, HeaderValue::from_static("no-cache"))]
        } else {
            vec![]
        };
        self.get_json(&url, headers).await
    }

    pub async fn stats(&self, username: &str) -> Result<Option<StatsDoc>, ChessComError> {
        let url = format!("{}/pub/player/{username}/stats", self.base_url);
        self.get_json(&url, vec![]).await
    }

    pub async fn archives(&self, username: &str) -> Result<Option<Vec<String>>, ChessComError> {
        let url = format!("{}/pub/player/{username}/games/archives", self.base_url);
        let doc: Option<ArchivesDoc> = self.get_json(&url, vec![]).await?;
        Ok(doc.map(|d| d.archives))
    }

    /// One monthly archive, with ETag / If-Modified-Since. A missing month counts as empty.
    pub async fn month(&self, url: &str, cond: &Conditional) -> Result<Fetched, ChessComError> {
        let mut headers = Vec::new();
        if let Some(value) = cond.etag.as_deref().and_then(|e| HeaderValue::from_str(e).ok()) {
            headers.push((header::IF_NONE_MATCH, value));
        }
        if let Some(value) = cond.last_modified.as_deref().and_then(|l| HeaderValue::from_str(l).ok()) {
            headers.push((header::IF_MODIFIED_SINCE, value));
        }
        let resp = self.send(url, headers).await?;
        match resp.status() {
            StatusCode::NOT_MODIFIED => Ok(Fetched::NotModified),
            StatusCode::NOT_FOUND => Ok(Fetched::Modified {
                games: vec![],
                etag: None,
                last_modified: None,
            }),
            StatusCode::OK => {
                let etag = header_string(&resp, header::ETAG);
                let last_modified = header_string(&resp, header::LAST_MODIFIED);
                let doc: MonthDoc = resp.json().await?;
                Ok(Fetched::Modified {
                    games: doc.games,
                    etag,
                    last_modified,
                })
            }
            other => Err(ChessComError::Status(other.as_u16())),
        }
    }

    /// One monthly archive with no conditional headers, so the answer is always a full body. Used for
    /// live single-game lookups, where a 304 would carry no games.
    pub async fn month_games(&self, url: &str) -> Result<Vec<MonthGame>, ChessComError> {
        match self.month(url, &Conditional::default()).await? {
            Fetched::Modified { games, .. } => Ok(games),
            Fetched::NotModified => Err(ChessComError::Status(StatusCode::NOT_MODIFIED.as_u16())),
        }
    }

    async fn get_json<T: serde::de::DeserializeOwned>(
        &self,
        url: &str,
        headers: Vec<(header::HeaderName, HeaderValue)>,
    ) -> Result<Option<T>, ChessComError> {
        let resp = self.send(url, headers).await?;
        match resp.status() {
            StatusCode::NOT_FOUND => Ok(None),
            StatusCode::OK => Ok(Some(resp.json().await?)),
            other => Err(ChessComError::Status(other.as_u16())),
        }
    }

    async fn send(
        &self,
        url: &str,
        headers: Vec<(header::HeaderName, HeaderValue)>,
    ) -> Result<reqwest::Response, ChessComError> {
        let full = http::full_url(url, &self.base_url);
        http::gated_send(&self.http, &full, headers).await
    }
}

fn header_string(resp: &reqwest::Response, name: header::HeaderName) -> Option<String> {
    resp.headers()
        .get(name)
        .and_then(|v| v.to_str().ok())
        .map(str::to_owned)
}

/// The profile URL. `fresh` adds `?ts={now_ms}`: a new query string is a cache miss at the CDN.
fn profile_url(base: &str, username: &str, fresh: bool, now_ms: i64) -> String {
    let url = format!("{base}/pub/player/{username}");
    if fresh {
        format!("{url}?ts={now_ms}")
    } else {
        url
    }
}

#[cfg(test)]
mod tests {
    use super::profile_url;

    #[test]
    fn fresh_profile_url_carries_a_cache_busting_ts() {
        assert_eq!(
            profile_url("http://m", "x", true, 1733),
            "http://m/pub/player/x?ts=1733"
        );
    }

    #[test]
    fn non_fresh_profile_url_has_no_query() {
        assert_eq!(profile_url("http://m", "x", false, 1733), "http://m/pub/player/x");
    }
}
