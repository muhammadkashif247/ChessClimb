use std::net::SocketAddr;

use axum::{
    extract::ConnectInfo,
    http::{header::AUTHORIZATION, Request, StatusCode},
    response::{IntoResponse, Response},
};
use base64::{engine::general_purpose::URL_SAFE_NO_PAD, Engine};
use tower_governor::{key_extractor::KeyExtractor, GovernorError};

use super::codes::hash_token;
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

/// Per user for the signed-in routes: a hash of the bearer token, so the token itself is never stored.
/// Requests without an Authorization header fall back to the client IP.
#[derive(Clone)]
pub struct TokenKey;

impl KeyExtractor for TokenKey {
    type Key = String;

    fn extract<T>(&self, req: &Request<T>) -> Result<String, GovernorError> {
        // The same token AuthUser reads, so `Bearer tok` and `Bearer   tok` share a bucket.
        let token = req
            .headers()
            .get(AUTHORIZATION)
            .and_then(|v| v.to_str().ok())
            .and_then(|v| v.strip_prefix("Bearer "))
            .map(str::trim)
            .filter(|t| !t.is_empty());
        Ok(match token {
            Some(token) => format!("tok:{}", URL_SAFE_NO_PAD.encode(hash_token(token))),
            None => format!("ip:{}", client_ip(req)),
        })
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

    fn req(auth: Option<&str>) -> Request<()> {
        let mut b = Request::builder().uri("/v1/drill/x/answer");
        if let Some(a) = auth {
            b = b.header(AUTHORIZATION, a);
        }
        b.body(()).unwrap()
    }

    #[test]
    fn token_key_is_per_token_and_hides_the_token() {
        let a = TokenKey.extract(&req(Some("Bearer secret-a"))).unwrap();
        assert_eq!(a, TokenKey.extract(&req(Some("Bearer secret-a"))).unwrap());
        assert_ne!(a, TokenKey.extract(&req(Some("Bearer secret-b"))).unwrap());
        assert!(!a.contains("secret-a"));
    }

    #[test]
    fn token_key_ignores_extra_spaces_after_the_prefix() {
        assert_eq!(
            TokenKey.extract(&req(Some("Bearer tok"))).unwrap(),
            TokenKey.extract(&req(Some("Bearer   tok"))).unwrap()
        );
    }

    #[test]
    fn token_key_with_an_empty_or_unprefixed_token_falls_back_to_the_ip() {
        let ip = format!("ip:{}", client_ip(&req(None)));
        assert_eq!(TokenKey.extract(&req(Some("Bearer   "))).unwrap(), ip);
        assert_eq!(TokenKey.extract(&req(Some("tok"))).unwrap(), ip);
    }

    #[test]
    fn token_key_without_a_header_falls_back_to_the_ip() {
        let key = TokenKey.extract(&req(None)).unwrap();
        assert_eq!(key, format!("ip:{}", client_ip(&req(None))));
    }
}
