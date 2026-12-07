mod auth;
mod coach;
mod explain;
mod games;
mod goals;
mod health;
mod insights;
mod ladder;
mod lessons;
mod me;
mod plan;
mod sync;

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
    let v1 = Router::new()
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
        .route("/coach/messages", get(coach::messages).post(coach::send));
    Router::new()
        .route("/healthz", get(health::healthz))
        .nest("/v1", v1)
        .with_state(state)
}
