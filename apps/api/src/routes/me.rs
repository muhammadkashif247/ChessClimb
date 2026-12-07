use axum::{extract::State, http::StatusCode, Json};

use crate::{auth::AuthUser, error::AppError, state::AppState, user::{self, User}};

pub async fn get(State(state): State<AppState>, auth: AuthUser) -> Result<Json<User>, AppError> {
    let user = user::load(&state.db, auth.id)
        .await?
        .ok_or_else(AppError::unauthorized)?;
    Ok(Json(user))
}

pub async fn delete(State(state): State<AppState>, auth: AuthUser) -> Result<StatusCode, AppError> {
    user::delete(&state.db, auth.id).await?;
    Ok(StatusCode::NO_CONTENT)
}
