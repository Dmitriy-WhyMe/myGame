mod health;
mod status;

use axum::{
    Json, Router,
    http::StatusCode,
    response::{IntoResponse, Response},
    routing::{get, post},
};
use serde::Serialize;

use crate::service::monster::{self, MonsterService};

pub fn router(service: MonsterService) -> Router {
    Router::new()
        .route("/health", get(health::health))
        .route("/ready", get(health::ready))
        .route("/status", get(status::status))
        .route("/monsters", get(monster::list))
        .route("/monsters/{monster_id}", get(monster::get_one))
        .route("/monsters/generate", post(monster::generate))
        .route("/monsters/{monster_id}/died", post(monster::died))
        .route(
            "/monsters/{monster_id}/battle-result",
            post(monster::apply_battle_result),
        )
        .method_not_allowed_fallback(method_not_allowed)
        .fallback(not_found)
        .with_state(service)
}

#[derive(Serialize)]
pub struct ApiError {
    success: bool,
    code: &'static str,
    message: &'static str,
}

impl ApiError {
    pub const fn new(code: &'static str, message: &'static str) -> Self {
        Self {
            success: false,
            code,
            message,
        }
    }

    pub fn response(self, status: StatusCode) -> Response {
        (status, Json(self)).into_response()
    }
}

async fn not_found() -> Response {
    ApiError::new("NOT_FOUND", "Endpoint not found").response(StatusCode::NOT_FOUND)
}

async fn method_not_allowed() -> Response {
    ApiError::new("METHOD_NOT_ALLOWED", "HTTP method is not allowed for this endpoint")
        .response(StatusCode::METHOD_NOT_ALLOWED)
}
