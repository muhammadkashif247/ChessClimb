use std::net::SocketAddr;

use axum::{
    extract::ConnectInfo,
    http::{Request, StatusCode},
    response::{IntoResponse, Response},
};
use tower_governor::{key_extractor::KeyExtractor, GovernorError};

use crate::error::AppError;

/// Client IP for rate limiting: `CF-Connecting-IP`, then the first `X-Forwarded-For` hop, then the peer.
#[derive(Clone)]
pub struct ClientIp;

impl KeyExtractor for ClientIp {
    type Key = String;

    fn extract<T>(&self, req: &Request<T>) -> Result<String, GovernorError> {
        Ok(client_ip(req))
    }
}

/// The 429 every rate limiter answers with.
pub fn rate_limited() -> Response {
    AppError::api(
        StatusCode::TOO_MANY_REQUESTS,
        "rate_limited",
        "Too many requests, try again in a minute",
    )
    .into_response()
}

pub fn client_ip<T>(req: &Request<T>) -> String {
    let header = |name: &str| {
        req.headers()
            .get(name)
            .and_then(|v| v.to_str().ok())
            .map(str::trim)
            .filter(|v| !v.is_empty())
            .map(str::to_owned)
    };
    if let Some(ip) = header("cf-connecting-ip") {
        return ip;
    }
    if let Some(first) = header("x-forwarded-for").and_then(|xff| xff.split(',').next().map(str::trim).map(str::to_owned)) {
        if !first.is_empty() {
            return first;
        }
    }
    req.extensions()
        .get::<ConnectInfo<SocketAddr>>()
        .map_or_else(|| "unknown".to_string(), |peer| peer.0.ip().to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn req() -> Request<()> {
        Request::builder().uri("/v1/auth/start").body(()).unwrap()
    }

    #[test]
    fn client_ip_falls_back_to_unknown_without_a_peer() {
        assert_eq!(client_ip(&req()), "unknown");
    }

    #[test]
    fn forwarded_for_wins_over_the_peer_and_takes_the_first_hop() {
        let r = Request::builder()
            .uri("/v1/auth/start")
            .header("x-forwarded-for", "203.0.113.7, 10.0.0.1")
            .body(())
            .unwrap();
        assert_eq!(client_ip(&r), "203.0.113.7");
    }
}
