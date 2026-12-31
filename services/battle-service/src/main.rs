mod battle;

use axum::{
    Json, Router,
    http::StatusCode,
    routing::{get, post},
};
use battle::{BattleRequest, BattleResult};
use serde::Serialize;
use std::net::SocketAddr;

#[derive(Serialize)]
struct ErrorResponse {
    success: bool,
    error: String,
}

async fn simulate(
    Json(request): Json<BattleRequest>,
) -> Result<Json<BattleResult>, (StatusCode, Json<ErrorResponse>)> {
    battle::simulate(request).map(Json).map_err(|error| {
        (
            StatusCode::BAD_REQUEST,
            Json(ErrorResponse {
                success: false,
                error,
            }),
        )
    })
}

async fn health() -> &'static str {
    "ok"
}

#[tokio::main]
async fn main() -> Result<(), Box<dyn std::error::Error>> {
    let host = std::env::var("BATTLE_SERVICE_HOST").unwrap_or_else(|_| "127.0.0.1".into());
    let port: u16 = std::env::var("BATTLE_SERVICE_PORT")
        .unwrap_or_else(|_| "8082".into())
        .parse()?;
    let address: SocketAddr = format!("{host}:{port}").parse()?;
    let listener = tokio::net::TcpListener::bind(address).await?;
    let app = Router::new()
        .route("/health", get(health))
        .route("/simulate", post(simulate));
    println!("battle-service listening on {address}");
    axum::serve(listener, app).await?;
    Ok(())
}
