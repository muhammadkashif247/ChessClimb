use axum::{extract::State, Json};

use crate::{auth::AuthUser, coach::context::{self, Context}, error::AppError, state::AppState};

/// `GET /v1/coach/context`: the player context the browser coach is given (spec 09).
pub async fn context(State(state): State<AppState>, auth: AuthUser) -> Result<Json<Context>, AppError> {
    Ok(Json(context::load(&state.db, auth.id).await?))
}
