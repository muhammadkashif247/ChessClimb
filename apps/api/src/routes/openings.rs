use axum::{extract::State, Json};
use serde::Serialize;

use crate::{
    auth::AuthUser,
    error::AppError,
    openings::mine::{self as data, Mistake, Opening},
    state::AppState,
};

/// Contract `GET /openings/mine`.
#[derive(Debug, Serialize)]
pub struct MineView {
    pub openings: Vec<Opening>,
    pub mistakes: Vec<Mistake>,
}

/// `GET /v1/openings/mine`
pub async fn mine(State(state): State<AppState>, auth: AuthUser) -> Result<Json<MineView>, AppError> {
    let openings = data::openings(&state.db, auth.id).await?;
    let mistakes = data::mistakes(&state.db, auth.id).await?;
    Ok(Json(MineView { openings, mistakes }))
}
