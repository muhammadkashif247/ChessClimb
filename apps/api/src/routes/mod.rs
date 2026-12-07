mod auth;
mod coach;
mod drill;
mod explain;
mod games;
mod goals;
mod health;
mod insights;
mod ladder;
mod lessons;
mod me;
mod openings;
mod plan;
mod puzzles;
mod scenarios;
mod sync;
mod test_time;

use axum::{
    routing::{get, post},
    Router,
};

use std::{sync::Arc, time::Duration};

use tower_governor::{governor::GovernorConfigBuilder, GovernorError, GovernorLayer};

use crate::{
    auth::rate_limit::{rate_limited, ClientIp, TokenKey},
    state::AppState,
};

/// Runs `retain` every minute on a background task. Each limiter's `retain_recent` drops keys that
/// have been idle long enough to be full again, so the per-key store stays bounded.
fn retain_every_minute(retain: impl Fn() + Send + 'static) {
    tokio::spawn(async move {
        let mut tick = tokio::time::interval(Duration::from_secs(60));
        loop {
            tick.tick().await;
            retain();
        }
    });
}

/// `/healthz` at the root; everything else under `/v1`.
pub fn router(state: AppState) -> Router {
    // 10 requests per minute per client IP: a burst of 10, one token back every 6 s.
    let ip_config = Arc::new(
        GovernorConfigBuilder::default()
            .per_millisecond(6_000)
            .burst_size(10)
            .key_extractor(ClientIp)
            .finish()
            .expect("valid rate limit config"),
    );
    retain_every_minute({
        let config = ip_config.clone();
        move || config.limiter().retain_recent()
    });
    let rate_limit = GovernorLayer::new(ip_config).error_handler(|_: GovernorError| rate_limited());
    // 30 requests per minute per user (token), a burst of 10: the routes that cost an LLM call or an engine run.
    let user_config = Arc::new(
        GovernorConfigBuilder::default()
            .per_millisecond(2_000)
            .burst_size(10)
            .key_extractor(TokenKey)
            .finish()
            .expect("valid rate limit config"),
    );
    retain_every_minute({
        let config = user_config.clone();
        move || config.limiter().retain_recent()
    });
    let user_limit = GovernorLayer::new(user_config).error_handler(|_: GovernorError| rate_limited());
    let paced_routes = Router::new()
        .route("/drill/{id}/answer", post(drill::answer))
        .route("/scenario-runs/{id}/move", post(scenarios::play))
        .route("/games/{id}/explain/{ply}", post(explain::explain))
        .route("/coach/messages", post(coach::send))
        .layer(user_limit);
    let auth_routes = Router::new()
        .route("/auth/start", post(auth::start))
        .route("/auth/verify", post(auth::verify))
        .route("/auth/logout", post(auth::logout))
        .layer(rate_limit);
    let test_only = state.cfg.app_env == "test";
    let mut v1 = Router::new()
        .merge(auth_routes)
        .merge(paced_routes)
        .route("/me", get(me::get).delete(me::delete))
        .route("/sync", post(sync::trigger))
        .route("/sync/status", get(sync::status))
        .route("/insights", get(insights::get))
        .route("/games", get(games::list))
        .route("/games/{id}", get(games::detail))
        .route("/ladder", get(ladder::get))
        .route("/goals", get(goals::get))
        .route("/plan/today", get(plan::today))
        .route("/lessons", get(lessons::list))
        .route("/lessons/{id}", get(lessons::get))
        .route("/lessons/{id}/complete", post(lessons::complete))
        .route("/coach/messages", get(coach::messages))
        .route("/puzzles/next", get(puzzles::next))
        .route("/puzzles/batch", get(puzzles::batch))
        .route("/puzzles/attempts/bulk", post(puzzles::bulk))
        .route("/puzzles/{id}/attempt", post(puzzles::attempt))
        .route("/drill/next", get(drill::next))
        .route("/scenarios", get(scenarios::groups))
        .route("/scenarios/{id}/runs", post(scenarios::start))
        .route("/openings/repertoire", get(openings::repertoire))
        .route("/openings/drill", get(openings::drill_next))
        .route("/openings/drill/{id}", post(openings::drill_answer))
        .route("/openings/deviations", get(openings::deviations));
    if test_only {
        v1 = v1.route("/__test/time-travel", post(test_time::travel));
    }
    Router::new()
        .route("/healthz", get(health::healthz))
        .nest("/v1", v1)
        .with_state(state)
}
