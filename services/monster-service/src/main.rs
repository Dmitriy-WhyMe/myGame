mod api;
mod config;
mod error;
mod service;

use std::net::SocketAddr;

use tokio::net::TcpListener;
use tracing::{error, info};
use tracing_subscriber::EnvFilter;

use crate::{config::Config, error::AppError, service::monster::MonsterService};

#[tokio::main]
async fn main() {
    if let Err(error) = run().await {
        eprintln!("monster-service failed to start: {error}");
        std::process::exit(1);
    }
}

async fn run() -> Result<(), AppError> {
    init_tracing()?;
    let config = Config::from_env()?;
    let address = SocketAddr::new(config.host, config.port);
    let service = MonsterService::load(config)
        .await
        .map_err(AppError::State)?;
    service.start_workers();
    let listener = TcpListener::bind(address)
        .await
        .map_err(|source| AppError::Bind { address, source })?;

    info!(service = "monster-service", %address, "HTTP server started");

    axum::serve(listener, api::router(service))
        .with_graceful_shutdown(shutdown_signal())
        .await
        .map_err(AppError::Serve)?;

    info!(service = "monster-service", "HTTP server stopped");
    Ok(())
}

fn init_tracing() -> Result<(), AppError> {
    let filter = match std::env::var("RUST_LOG") {
        Ok(value) => EnvFilter::try_new(value)
            .map_err(|error| AppError::Config(format!("RUST_LOG is invalid: {error}")))?,
        Err(std::env::VarError::NotPresent) => EnvFilter::new("info"),
        Err(error) => {
            return Err(AppError::Config(format!(
                "RUST_LOG cannot be read: {error}"
            )));
        }
    };

    tracing_subscriber::fmt()
        .with_env_filter(filter)
        .json()
        .try_init()
        .map_err(|error| AppError::Logging(error.to_string()))
}

async fn shutdown_signal() {
    let ctrl_c = async {
        if let Err(error) = tokio::signal::ctrl_c().await {
            error!(%error, "failed to install Ctrl+C handler");
        }
    };

    #[cfg(unix)]
    let terminate = async {
        match tokio::signal::unix::signal(tokio::signal::unix::SignalKind::terminate()) {
            Ok(mut signal) => {
                signal.recv().await;
            }
            Err(error) => error!(%error, "failed to install SIGTERM handler"),
        }
    };

    #[cfg(not(unix))]
    let terminate = std::future::pending::<()>();

    tokio::select! {
        () = ctrl_c => {},
        () = terminate => {},
    }

    info!(service = "monster-service", "shutdown signal received");
}
