use std::{fmt, io, net::SocketAddr};

#[derive(Debug)]
pub enum AppError {
    Bind {
        address: SocketAddr,
        source: io::Error,
    },
    Config(String),
    Logging(String),
    State(String),
    Serve(io::Error),
}

impl fmt::Display for AppError {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            Self::Bind { address, source } => {
                write!(formatter, "cannot bind HTTP server to {address}: {source}")
            }
            Self::Config(message) => write!(formatter, "configuration error: {message}"),
            Self::Logging(message) => write!(formatter, "cannot initialize logging: {message}"),
            Self::State(message) => write!(formatter, "cannot load monster state: {message}"),
            Self::Serve(source) => write!(formatter, "HTTP server error: {source}"),
        }
    }
}

impl std::error::Error for AppError {}
