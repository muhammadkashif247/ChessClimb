use axum::{
    http::StatusCode,
    response::{IntoResponse, Response},
    Json,
};
use serde_json::json;

/// Every handler error. Renders as `{"error":{"code","message"}}`.
#[derive(Debug)]
pub enum AppError {
    Api {
        status: StatusCode,
        code: &'static str,
        message: String,
    },
    Internal(anyhow::Error),
}

impl AppError {
    pub fn api(status: StatusCode, code: &'static str, message: impl Into<String>) -> Self {
        Self::Api {
            status,
            code,
            message: message.into(),
        }
    }

    pub fn unauthorized() -> Self {
        Self::api(StatusCode::UNAUTHORIZED, "unauthorized", "Sign in again.")
    }
}

impl<E: Into<anyhow::Error>> From<E> for AppError {
    fn from(err: E) -> Self {
        Self::Internal(err.into())
    }
}

impl IntoResponse for AppError {
    fn into_response(self) -> Response {
        match self {
            Self::Api {
                status,
                code,
                message,
            } => (status, Json(json!({"error": {"code": code, "message": message}}))).into_response(),
            Self::Internal(err) => {
                tracing::error!(error = %err, "internal error");
                let body = json!({"error": {"code": "internal", "message": "Something went wrong."}});
                (StatusCode::INTERNAL_SERVER_ERROR, Json(body)).into_response()
            }
        }
    }
}
