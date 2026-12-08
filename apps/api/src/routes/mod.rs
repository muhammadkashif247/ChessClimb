mod analysis;
mod auth;
mod coach;
mod cron;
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
mod progress;
mod puzzles;
mod scenarios;
mod sync;
mod test_time;

use axum::{
    extract::DefaultBodyLimit,
    middleware,
    routing::{get, post},
    Router,
};

use crate::{auth::secret::require_secret, state::AppState};

/// A lesson save is at most 64 KB (spec 09).
const LESSON_BODY_LIMIT: usize = 64 * 1024;
/// An analysis post is at most 256 KB (spec 09 caps the evals; this caps the body).
const ANALYSIS_BODY_LIMIT: usize = 256 * 1024;
/// Auth bodies are a username or a verification id.
const AUTH_BODY_LIMIT: usize = 4 * 1024;
/// Small JSON posts: attempts, answers, runs, finishes, completions.
const SMALL_BODY_LIMIT: usize = 32 * 1024;
/// An offline attempts batch (at most 200 items).
const BULK_BODY_LIMIT: usize = 64 * 1024;

/// `/healthz` at the root; everything else under `/v1`.
pub fn router(state: AppState) -> Router {
    let auth_routes = Router::new()
        .route("/auth/start", post(auth::start))
        .route("/auth/verify", post(auth::verify))
        .route("/auth/logout", post(auth::logout))
        .route("/auth/device-code", post(auth::device_code_issue))
        .route("/auth/device-code/redeem", post(auth::device_code_redeem))
        .layer(DefaultBodyLimit::max(AUTH_BODY_LIMIT));
    let test_only = state.cfg.app_env == "test";
    let mut v1 = Router::new()
        .merge(auth_routes)
        .route("/cron/daily", get(cron::daily))
        .route("/me", get(me::get).delete(me::delete))
        .route("/sync/step", post(sync::step).layer(DefaultBodyLimit::max(SMALL_BODY_LIMIT)))
        .route("/sync/status", get(sync::status))
        .route("/analysis/queue", get(analysis::queue))
        .route(
            "/analysis/{game_id}",
            post(analysis::submit).layer(DefaultBodyLimit::max(ANALYSIS_BODY_LIMIT)),
        )
        .route("/insights", get(insights::get))
        .route("/insights/deep", get(insights::deep))
        .route("/games", get(games::list))
        .route("/games/{id}/moves", get(games::moves))
        .route("/ladder", get(ladder::get))
        .route("/goals", get(goals::get))
        .route("/plan/today", get(plan::today))
        .route("/progress", get(progress::get))
        .route("/lessons", get(lessons::list))
        .route(
            "/lessons/{id}",
            get(lessons::get)
                .put(lessons::put)
                .layer(DefaultBodyLimit::max(LESSON_BODY_LIMIT)),
        )
        .route(
            "/lessons/{id}/complete",
            post(lessons::complete).layer(DefaultBodyLimit::max(SMALL_BODY_LIMIT)),
        )
        .route("/coach/context", get(coach::context))
        .route("/puzzles/next", get(puzzles::next))
        .route("/puzzles/batch", get(puzzles::batch))
        .route("/puzzles/rush", get(puzzles::rush_run))
        .route(
            "/puzzles/attempts/bulk",
            post(puzzles::bulk).layer(DefaultBodyLimit::max(BULK_BODY_LIMIT)),
        )
        .route(
            "/puzzles/{id}/attempt",
            post(puzzles::attempt).layer(DefaultBodyLimit::max(SMALL_BODY_LIMIT)),
        )
        .route("/drill/next", get(drill::next))
        .route("/drill/{id}/answer", post(drill::answer).layer(DefaultBodyLimit::max(SMALL_BODY_LIMIT)))
        .route("/scenarios", get(scenarios::groups))
        .route(
            "/scenarios/{id}/runs",
            post(scenarios::start).layer(DefaultBodyLimit::max(SMALL_BODY_LIMIT)),
        )
        .route(
            "/scenario-runs/{id}/finish",
            post(scenarios::finish).layer(DefaultBodyLimit::max(SMALL_BODY_LIMIT)),
        )
        .route("/openings/repertoire", get(openings::repertoire))
        .route("/openings/drill", get(openings::drill_next))
        .route(
            "/openings/drill/{id}",
            post(openings::drill_answer).layer(DefaultBodyLimit::max(SMALL_BODY_LIMIT)),
        )
        .route("/openings/deviations", get(openings::deviations));
    if test_only {
        v1 = v1.route("/__test/time-travel", post(test_time::travel));
    }
    Router::new()
        .route("/healthz", get(health::healthz))
        .nest("/v1", v1)
        .with_state(state.clone())
        .layer(middleware::from_fn_with_state(state, require_secret))
}
