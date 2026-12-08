use axum::{extract::State, Json};
use serde::Serialize;

use crate::{
    auth::AuthUser,
    endgames::{self, Endgame},
    error::AppError,
    state::AppState,
};

/// Contract `{items: Endgame[]}` (spec 14 §2).
#[derive(Debug, Serialize)]
pub struct EndgameList {
    pub items: Vec<Endgame>,
}

/// `GET /v1/endgames`
pub async fn list(State(state): State<AppState>, auth: AuthUser) -> Result<Json<EndgameList>, AppError> {
    let items = endgames::load(&state.db, auth.id).await?;
    Ok(Json(EndgameList { items }))
}
