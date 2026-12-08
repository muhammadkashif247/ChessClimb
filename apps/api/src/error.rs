use axum::{
    http::StatusCode,
    response::{IntoResponse, Response},
    Json,
};
use serde_json::{json, Value};

/// Every handler error. Renders as `{"error":{"code","message"}}`, plus any fields in `extra`.
#[derive(Debug)]
pub enum AppError {
    Api {
        status: StatusCode,
        code: &'static str,
        message: String,
        extra: Option<Value>,
    },
    Internal(anyhow::Error),
}

impl AppError {
    pub fn api(status: StatusCode, code: &'static str, message: impl Into<String>) -> Self {
        Self::Api {
            status,
            code,
            message: message.into(),
            extra: None,
        }
    }

    /// An API error whose object also carries `extra`, a JSON object (e.g. `{"url": ...}`).
    pub fn api_with(status: StatusCode, code: &'static str, message: impl Into<String>, extra: Value) -> Self {
        Self::Api {
            status,
            code,
            message: message.into(),
            extra: Some(extra),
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
                extra,
            } => {
                let mut error = json!({"code": code, "message": message});
                if let (Some(Value::Object(extra)), Some(obj)) = (extra, error.as_object_mut()) {
                    obj.extend(extra);
                }
                (status, Json(json!({"error": error}))).into_response()
            }
            Self::Internal(err) => {
                tracing::error!(error = %err, "internal error");
                let body = json!({"error": {"code": "internal", "message": "Something went wrong."}});
                (StatusCode::INTERNAL_SERVER_ERROR, Json(body)).into_response()
            }
        }
    }
}
