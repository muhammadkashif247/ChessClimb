use axum::{
    extract::{Path, Query, State},
    http::{header, HeaderMap, StatusCode},
    response::IntoResponse,
    Json,
};
use serde::Deserialize;
use uuid::Uuid;

use crate::{
    analysis::list::{self, Filter, GameSummary, Page},
    auth::{
        rate_limit::{self, Scope},
        AuthUser,
    },
    error::AppError,
    review::live,
    state::AppState,
};

#[derive(Debug, Deserialize)]
pub struct ListQuery {
    pub filter: Option<String>,
    pub page: Option<i64>,
    pub per_page: Option<i64>,
}

/// `GET /v1/games?filter=all|losses|analysed&page=&per_page=`
pub async fn list(
    State(state): State<AppState>,
    auth: AuthUser,
    Query(query): Query<ListQuery>,
) -> Result<Json<Page<GameSummary>>, AppError> {
    let filter = Filter::parse(query.filter.as_deref()).ok_or_else(|| {
        AppError::api(StatusCode::BAD_REQUEST, "invalid_filter", "filter must be all, losses or analysed.")
    })?;
    let page = clamp_page(query.page);
    let per_page = query.per_page.unwrap_or(20).clamp(1, 100);
    let result = list::page(&state.db, auth.id, filter, page, per_page).await?;
    Ok(Json(result))
}

/// The requested page, kept in 1..=100000 so a huge offset cannot reach the database.
fn clamp_page(page: Option<i64>) -> i64 {
    page.unwrap_or(1).clamp(1, 100_000)
}

/// `GET /v1/games/{id}/moves`: the game's moves and clocks, fetched live from chess.com. Stores nothing
/// but `reviewed_at`. 404 when the game is not the user's or not in its archive; 502 when chess.com is
/// unavailable; 429 past 20 a minute per client IP.
pub async fn moves(
    State(state): State<AppState>,
    auth: AuthUser,
    headers: HeaderMap,
    Path(id): Path<String>,
) -> Result<impl IntoResponse, AppError> {
    rate_limit::limit(&state.db, &headers, Scope::Moves).await?;
    let not_found = || AppError::api(StatusCode::NOT_FOUND, "not_found", "Game not found.");
    let game_id = Uuid::parse_str(&id).map_err(|_| not_found())?;
    let game = live::load(&state, auth.id, game_id).await?.ok_or_else(not_found)?;
    Ok(([(header::CACHE_CONTROL, "private, max-age=3600")], Json(game)))
}

#[cfg(test)]
mod tests {
    use super::clamp_page;

    #[test]
    fn page_is_clamped_to_one_through_one_hundred_thousand() {
        assert_eq!(clamp_page(None), 1);
        assert_eq!(clamp_page(Some(-4)), 1);
        assert_eq!(clamp_page(Some(7)), 7);
        assert_eq!(clamp_page(Some(i64::MAX)), 100_000);
    }
}
