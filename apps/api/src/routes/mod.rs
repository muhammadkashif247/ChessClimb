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
    http::StatusCode,
    response::IntoResponse,
    routing::{get, post},
    Router,
};

use tower_governor::{governor::GovernorConfigBuilder, GovernorError, GovernorLayer};

use crate::{auth::rate_limit::ClientIp, error::AppError, state::AppState};

/// `/healthz` at the root; everything else under `/v1`.
pub fn router(state: AppState) -> Router {
    // 10 requests per minute per client IP: a burst of 10, one token back every 6 s.
    let rate_limit = GovernorLayer::new(
        GovernorConfigBuilder::default()
            .per_millisecond(6_000)
            .burst_size(10)
            .key_extractor(ClientIp)
            .finish()
            .expect("valid rate limit config"),
    )
    .error_handler(|_: GovernorError| {
        AppError::api(
            StatusCode::TOO_MANY_REQUESTS,
            "rate_limited",
            "Too many requests, try again in a minute",
        )
        .into_response()
    });
    let auth_routes = Router::new()
        .route("/auth/start", post(auth::start))
        .route("/auth/verify", post(auth::verify))
        .route("/auth/logout", post(auth::logout))
        .layer(rate_limit);
    let test_only = state.cfg.app_env == "test";
    let mut v1 = Router::new()
        .merge(auth_routes)
        .route("/me", get(me::get).delete(me::delete))
        .route("/sync", post(sync::trigger))
        .route("/sync/status", get(sync::status))
        .route("/insights", get(insights::get))
        .route("/games", get(games::list))
        .route("/games/{id}", get(games::detail))
        .route("/ladder", get(ladder::get))
        .route("/goals", get(goals::get))
        .route("/plan/today", get(plan::today))
        .route("/games/{id}/explain/{ply}", post(explain::explain))
        .route("/lessons", get(lessons::list))
        .route("/lessons/{id}", get(lessons::get))
        .route("/lessons/{id}/complete", post(lessons::complete))
        .route("/coach/messages", get(coach::messages).post(coach::send))
        .route("/puzzles/next", get(puzzles::next))
        .route("/puzzles/batch", get(puzzles::batch))
        .route("/puzzles/attempts/bulk", post(puzzles::bulk))
        .route("/puzzles/{id}/attempt", post(puzzles::attempt))
        .route("/drill/next", get(drill::next))
        .route("/drill/{id}/answer", post(drill::answer))
        .route("/scenarios", get(scenarios::groups))
        .route("/scenarios/{id}/runs", post(scenarios::start))
        .route("/scenario-runs/{id}/move", post(scenarios::play))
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
