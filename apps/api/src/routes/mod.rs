mod analysis;
mod auth;
mod coach;
mod drill;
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
    extract::DefaultBodyLimit,
    routing::{get, post},
    Router,
};

use std::{sync::Arc, time::Duration};

use tower_governor::{governor::GovernorConfigBuilder, GovernorError, GovernorLayer};

use crate::{auth::rate_limit::{rate_limited, ClientIp}, state::AppState};

/// A lesson save is at most 64 KB (spec 09).
const LESSON_BODY_LIMIT: usize = 64 * 1024;
/// An analysis post is at most 256 KB (spec 09 caps the evals; this caps the body).
const ANALYSIS_BODY_LIMIT: usize = 256 * 1024;

/// Runs `retain` every minute on a background task. The limiter's `retain_recent` drops keys that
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
    // Auth only: 10 requests per minute per client IP, a burst of 10. (Replaced by the Postgres window
    // limiter in the Vercel step.)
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
    let auth_routes = Router::new()
        .route("/auth/start", post(auth::start))
        .route("/auth/verify", post(auth::verify))
        .route("/auth/logout", post(auth::logout))
        .layer(rate_limit);
    let test_only = state.cfg.app_env == "test";
    let mut v1 = Router::new()
        .merge(auth_routes)
        .route("/me", get(me::get).delete(me::delete))
        .route("/sync/step", post(sync::step))
        .route("/sync/status", get(sync::status))
        .route("/analysis/queue", get(analysis::queue))
        .route(
            "/analysis/{game_id}",
            post(analysis::submit).layer(DefaultBodyLimit::max(ANALYSIS_BODY_LIMIT)),
        )
        .route("/insights", get(insights::get))
        .route("/games", get(games::list))
        .route("/games/{id}", get(games::detail))
        .route("/games/{id}/facts/{ply}", get(games::facts))
        .route("/ladder", get(ladder::get))
        .route("/goals", get(goals::get))
        .route("/plan/today", get(plan::today))
        .route("/lessons", get(lessons::list))
        .route(
            "/lessons/{id}",
            get(lessons::get)
                .put(lessons::put)
                .layer(DefaultBodyLimit::max(LESSON_BODY_LIMIT)),
        )
        .route("/lessons/{id}/complete", post(lessons::complete))
        .route("/coach/context", get(coach::context))
        .route("/puzzles/next", get(puzzles::next))
        .route("/puzzles/batch", get(puzzles::batch))
        .route("/puzzles/attempts/bulk", post(puzzles::bulk))
        .route("/puzzles/{id}/attempt", post(puzzles::attempt))
        .route("/drill/next", get(drill::next))
        .route("/drill/{id}/answer", post(drill::answer))
        .route("/scenarios", get(scenarios::groups))
        .route("/scenarios/{id}/runs", post(scenarios::start))
        .route("/scenario-runs/{id}/finish", post(scenarios::finish))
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
