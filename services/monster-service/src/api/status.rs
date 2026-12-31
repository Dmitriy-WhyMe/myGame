use axum::Json;
use serde::Serialize;

#[derive(Serialize)]
pub struct StatusResponse {
    service: &'static str,
    version: &'static str,
    status: &'static str,
    mode: &'static str,
    features: Features,
}

#[derive(Serialize)]
struct Features {
    monster_generation: bool,
    monster_respawn: bool,
    database: bool,
}

pub async fn status() -> Json<StatusResponse> {
    Json(StatusResponse {
        service: "monster-service",
        version: env!("CARGO_PKG_VERSION"),
        status: "running",
        mode: "active",
        features: Features {
            monster_generation: true,
            monster_respawn: true,
            database: false,
        },
    })
}
