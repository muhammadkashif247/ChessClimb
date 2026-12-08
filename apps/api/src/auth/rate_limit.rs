//! The limiter (spec 09): per client IP and minute, 10 requests on `/auth/start`, 30 each on `/auth/verify`
//! and device-code redeem, and 20 on `/games/{id}/moves`. Each endpoint has its own bucket. One upsert per request into `auth_attempts`, keyed by the minute window.
use std::net::{IpAddr, Ipv6Addr};

use axum::http::{HeaderMap, StatusCode};
use sqlx::PgPool;

use crate::error::AppError;

/// One limiter bucket per endpoint. Each has its own count per client IP and minute.
#[derive(Debug, Clone, Copy)]
pub enum Scope {
    Start,
    Verify,
    Redeem,
    Moves,
}

impl Scope {
    fn prefix(self) -> &'static str {
        match self {
            Self::Start => "start",
            Self::Verify => "verify",
            Self::Redeem => "redeem",
            Self::Moves => "moves",
        }
    }

    fn per_minute(self) -> i64 {
        match self {
            Self::Start => 10,
            Self::Verify | Self::Redeem => 30,
            Self::Moves => 20,
        }
    }
}

/// Client IP for the limiter. The BFF sends `x-client-ip` (Vercel rewrites `x-forwarded-for` on the
/// API side), and the secret guard ensures only the BFF reaches us. Local dev falls back to the first
/// `x-forwarded-for` hop. Invalid values are ignored; None when neither holds a valid IP.
pub fn client_ip(headers: &HeaderMap) -> Option<String> {
    header_str(headers, "x-client-ip")
        .and_then(parse_ip)
        .or_else(|| header_str(headers, "x-forwarded-for").and_then(|xff| parse_ip(xff.split(',').next()?)))
}

/// Counts this request against its client IP and endpoint. With no valid IP, the limiter is skipped (no
/// shared bucket) and a warning is logged.
pub async fn limit(db: &PgPool, headers: &HeaderMap, scope: Scope) -> Result<(), AppError> {
    match client_ip(headers) {
        Some(ip) => check(db, &format!("{}:{}", scope.prefix(), limiter_key(&ip)), scope.per_minute()).await,
        None => {
            tracing::warn!("no valid client IP on auth request; rate limit skipped");
            Ok(())
        }
    }
}

/// Counts this request in the current minute and fails with 429 `rate_limited` past the limit.
async fn check(db: &PgPool, key: &str, per_minute: i64) -> Result<(), AppError> {
    let count: i32 = sqlx::query_scalar(
        "insert into auth_attempts (key, window_start, count) values ($1, date_trunc('minute', now()), 1) \
         on conflict (key, window_start) do update set count = auth_attempts.count + 1 \
         returning count",
    )
    .bind(key)
    .fetch_one(db)
    .await?;
    if i64::from(count) > per_minute {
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

/// The bucket an address counts in: IPv4 as is; IPv6 as its /64 prefix, so one host cannot escape the
/// limit by rotating addresses inside its own subnet.
pub fn limiter_key(ip: &str) -> String {
    match ip.parse::<IpAddr>() {
        Ok(IpAddr::V6(v6)) => {
            let s = v6.segments();
            format!("{}/64", Ipv6Addr::new(s[0], s[1], s[2], s[3], 0, 0, 0, 0))
        }
        _ => ip.to_string(),
    }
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
    fn ipv6_is_bucketed_by_slash_64() {
        assert_eq!(limiter_key("2001:db8:1:2:aaaa:bbbb:cccc:dddd"), "2001:db8:1:2::/64");
        assert_eq!(limiter_key("2001:db8:1:2::1"), limiter_key("2001:db8:1:2:ffff::9"));
        assert_ne!(limiter_key("2001:db8:1:2::1"), limiter_key("2001:db8:1:3::1"));
    }

    #[test]
    fn ipv4_keys_are_the_address() {
        assert_eq!(limiter_key("198.51.100.4"), "198.51.100.4");
    }

    #[test]
    fn endpoints_have_separate_limits() {
        assert_eq!(Scope::Start.per_minute(), 10);
        assert_eq!(Scope::Verify.per_minute(), 30);
        assert_eq!(Scope::Redeem.per_minute(), 30);
        assert_eq!(Scope::Moves.per_minute(), 20);
        assert_ne!(Scope::Start.prefix(), Scope::Verify.prefix());
        assert_ne!(Scope::Verify.prefix(), Scope::Redeem.prefix());
        assert_ne!(Scope::Redeem.prefix(), Scope::Moves.prefix());
    }

    #[test]
    fn rate_limited_is_429_with_contract_code() {
        let res = rate_limited().into_response();
        assert_eq!(res.status(), StatusCode::TOO_MANY_REQUESTS);
    }
}
