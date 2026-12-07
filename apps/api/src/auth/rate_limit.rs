use std::net::SocketAddr;

use axum::{extract::ConnectInfo, http::Request};
use tower_governor::{key_extractor::KeyExtractor, GovernorError};

/// Client IP for rate limiting: `CF-Connecting-IP`, then the first `X-Forwarded-For` hop, then the peer.
#[derive(Clone)]
pub struct ClientIp;

impl KeyExtractor for ClientIp {
    type Key = String;

    fn extract<T>(&self, req: &Request<T>) -> Result<String, GovernorError> {
        Ok(client_ip(req))
    }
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
