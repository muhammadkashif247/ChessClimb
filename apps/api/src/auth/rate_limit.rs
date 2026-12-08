//! The auth limiter (spec 09): at most 10 requests per client IP per minute on `/auth/start` and
//! `/auth/verify`. One upsert per request into `auth_attempts`, keyed by the minute window.
use std::net::IpAddr;

use axum::http::{HeaderMap, StatusCode};
use sqlx::PgPool;

use crate::error::AppError;

const LIMIT_PER_MINUTE: i64 = 10;

/// Client IP for the limiter. The BFF sends `x-client-ip` (Vercel rewrites `x-forwarded-for` on the
/// API side), and the secret guard ensures only the BFF reaches us. Local dev falls back to the first
/// `x-forwarded-for` hop. Invalid values are ignored; None when neither holds a valid IP.
pub fn client_ip(headers: &HeaderMap) -> Option<String> {
    header_str(headers, "x-client-ip")
        .and_then(parse_ip)
        .or_else(|| header_str(headers, "x-forwarded-for").and_then(|xff| parse_ip(xff.split(',').next()?)))
}

/// Counts this request against its client IP. With no valid IP, the limiter is skipped (no shared
/// bucket) and a warning is logged.
pub async fn limit(db: &PgPool, headers: &HeaderMap) -> Result<(), AppError> {
    match client_ip(headers) {
        Some(ip) => check(db, &ip).await,
        None => {
            tracing::warn!("no valid client IP on auth request; rate limit skipped");
            Ok(())
        }
    }
}

/// Counts this request in the current minute and fails with 429 `rate_limited` past the limit.
async fn check(db: &PgPool, ip: &str) -> Result<(), AppError> {
    let count: i32 = sqlx::query_scalar(
        "insert into auth_attempts (key, window_start, count) values ($1, date_trunc('minute', now()), 1) \
         on conflict (key, window_start) do update set count = auth_attempts.count + 1 \
         returning count",
    )
    .bind(ip)
    .fetch_one(db)
    .await?;
    if i64::from(count) > LIMIT_PER_MINUTE {
        return Err(rate_limited());
    }
    Ok(())
}

/// The 429 every limiter answers with.
pub fn rate_limited() -> AppError {
    AppError::api(
        StatusCode::TOO_MANY_REQUESTS,
        "rate_limited",
        "Too many requests, try again in a minute",
    )
}

fn header_str<'a>(headers: &'a HeaderMap, name: &str) -> Option<&'a str> {
    headers.get(name).and_then(|v| v.to_str().ok())
}

/// Parses a trimmed IPv4 or IPv6 address and returns its canonical form.
fn parse_ip(raw: &str) -> Option<String> {
    raw.trim().parse::<IpAddr>().ok().map(|ip| ip.to_string())
}

#[cfg(test)]
mod tests {
    use axum::response::IntoResponse;

    use super::*;

    fn headers(pairs: &[(&'static str, &'static str)]) -> HeaderMap {
        let mut h = HeaderMap::new();
        for (name, value) in pairs {
            h.insert(*name, value.parse().unwrap());
        }
        h
    }

    #[test]
    fn client_ip_prefers_x_client_ip_over_forwarded_for() {
        let h = headers(&[("x-client-ip", "198.51.100.4"), ("x-forwarded-for", "203.0.113.7")]);
        assert_eq!(client_ip(&h).as_deref(), Some("198.51.100.4"));
    }

    #[test]
    fn client_ip_falls_back_to_first_forwarded_hop() {
        let h = headers(&[("x-forwarded-for", "203.0.113.7, 10.0.0.1")]);
        assert_eq!(client_ip(&h).as_deref(), Some("203.0.113.7"));
    }

    #[test]
    fn client_ip_accepts_ipv6_and_canonicalises_it() {
        let h = headers(&[("x-client-ip", "2001:DB8:0:0::1")]);
        assert_eq!(client_ip(&h).as_deref(), Some("2001:db8::1"));
    }

    #[test]
    fn client_ip_ignores_invalid_values() {
        let bad_header = headers(&[("x-client-ip", "not-an-ip"), ("x-forwarded-for", "203.0.113.7")]);
        assert_eq!(client_ip(&bad_header).as_deref(), Some("203.0.113.7"));
        let bad_both = headers(&[("x-client-ip", "unknown"), ("x-forwarded-for", " , 10.0.0.1")]);
        assert_eq!(client_ip(&bad_both), None);
    }

    #[test]
    fn client_ip_is_none_without_headers() {
        assert_eq!(client_ip(&HeaderMap::new()), None);
    }

    #[test]
    fn rate_limited_is_429_with_contract_code() {
        let res = rate_limited().into_response();
        assert_eq!(res.status(), StatusCode::TOO_MANY_REQUESTS);
    }
}
