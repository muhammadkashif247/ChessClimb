use axum::{
    extract::{Path, Query, State},
    http::StatusCode,
    Json,
};
use serde::Deserialize;
use uuid::Uuid;

use serde_json::Value;

use crate::{
    analysis::{
        detail::{self, GameDetail},
        list::{self, Filter, GameSummary, Page},
    },
    auth::AuthUser,
    coach::facts,
    error::AppError,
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

/// `GET /v1/games/{id}`: also marks the game reviewed. Another user's game is a 404.
pub async fn detail(
    State(state): State<AppState>,
    auth: AuthUser,
    Path(id): Path<String>,
) -> Result<Json<GameDetail>, AppError> {
    let not_found = || AppError::api(StatusCode::NOT_FOUND, "not_found", "Game not found.");
    let game_id = Uuid::parse_str(&id).map_err(|_| not_found())?;
    let game = detail::load(&state.db, auth.id, game_id).await?.ok_or_else(not_found)?;
    Ok(Json(game))
}

/// `GET /v1/games/{id}/facts/{ply}`: the facts a browser explanation of the user's move may use
/// (contract `ExplainFacts`). 404 when the game is not the user's or the ply is not an analysed move.
pub async fn facts(
    State(state): State<AppState>,
    auth: AuthUser,
    Path((id, ply)): Path<(String, i32)>,
) -> Result<Json<Value>, AppError> {
    let not_found = || AppError::api(StatusCode::NOT_FOUND, "not_found", "Move not found.");
    let game_id = Uuid::parse_str(&id).map_err(|_| not_found())?;
    let found = facts::load(&state.db, auth.id, game_id, ply).await?.ok_or_else(not_found)?;
    Ok(Json(found.to_json()))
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
