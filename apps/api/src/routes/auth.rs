use axum::{extract::State, http::{HeaderMap, StatusCode}, Json};
use serde::Deserialize;
use uuid::Uuid;

use crate::{
    auth::{rate_limit::{self, Scope}, service, service::StartResponse, service::VerifyResponse, AuthUser},
    error::AppError,
    state::AppState,
};

#[derive(Deserialize)]
pub struct StartBody {
    pub username: String,
}

#[derive(Deserialize)]
pub struct VerifyBody {
    pub verification_id: Uuid,
}

pub async fn start(
    State(state): State<AppState>,
    headers: HeaderMap,
    Json(body): Json<StartBody>,
) -> Result<Json<StartResponse>, AppError> {
    rate_limit::limit(&state.db, &headers, Scope::Start).await?;
    Ok(Json(service::start(&state, &body.username).await?))
}

pub async fn verify(
    State(state): State<AppState>,
    headers: HeaderMap,
    Json(body): Json<VerifyBody>,
) -> Result<Json<VerifyResponse>, AppError> {
    rate_limit::limit(&state.db, &headers, Scope::Verify).await?;
    Ok(Json(service::verify(&state, body.verification_id).await?))
}

pub async fn logout(State(state): State<AppState>, user: AuthUser) -> Result<StatusCode, AppError> {
    service::logout(&state.db, &user.token_hash).await?;
    Ok(StatusCode::NO_CONTENT)
}
