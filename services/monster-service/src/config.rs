use std::{env, net::IpAddr, path::PathBuf, time::Duration};

use crate::error::AppError;

const DEFAULT_HOST: &str = "127.0.0.1";
const DEFAULT_PORT: u16 = 8081;

#[derive(Clone)]
pub struct Config {
    pub host: IpAddr,
    pub port: u16,
    pub game_server_host: String,
    pub game_server_port: u16,
    pub state_file: PathBuf,
    pub spawn_interval: Duration,
    pub target_fill_percentage: usize,
    pub max_monsters_per_region: usize,
    pub min_level: u8,
    pub max_level: u8,
    pub respawn_cooldown: Duration,
    pub respawn_queue_tick: Duration,
    pub respawn_task_timeout: Duration,
    pub max_respawns_per_tick: usize,
}

impl Config {
    pub fn from_env() -> Result<Self, AppError> {
        let host_value = env_value("MONSTER_SERVICE_HOST")?.unwrap_or_else(|| DEFAULT_HOST.into());
        let host = host_value.parse::<IpAddr>().map_err(|error| {
            AppError::Config(format!(
                "MONSTER_SERVICE_HOST must be a valid IP address, got '{host_value}': {error}"
            ))
        })?;

        let port = env_number("MONSTER_SERVICE_PORT", DEFAULT_PORT)?;
        if port == 0 {
            return Err(AppError::Config(
                "MONSTER_SERVICE_PORT must be greater than zero".into(),
            ));
        }

        let game_server_url = env_value("GAME_SERVER_URL")?
            .unwrap_or_else(|| "http://127.0.0.1:8080".into());
        let (game_server_host, game_server_port) = parse_http_endpoint(&game_server_url)?;

        let min_level = env_number("MONSTER_MIN_LEVEL", 1_u8)?;
        let max_level = env_number("MONSTER_MAX_LEVEL", 5_u8)?;
        if min_level == 0 || min_level > max_level {
            return Err(AppError::Config(
                "MONSTER_MIN_LEVEL must be greater than zero and not exceed MONSTER_MAX_LEVEL"
                    .into(),
            ));
        }
        let spawn_interval_seconds = env_number("MONSTER_SPAWN_INTERVAL_SECONDS", 60_u64)?;
        let respawn_cooldown_seconds =
            env_number("MONSTER_RESPAWN_COOLDOWN_SECONDS", 60_u64)?;
        let respawn_queue_tick_seconds =
            env_number("MONSTER_RESPAWN_QUEUE_TICK_SECONDS", 10_u64)?;
        let respawn_task_timeout_seconds =
            env_number("MONSTER_RESPAWN_TASK_TIMEOUT_SECONDS", 3600_u64)?;
        if [
            spawn_interval_seconds,
            respawn_cooldown_seconds,
            respawn_queue_tick_seconds,
            respawn_task_timeout_seconds,
        ]
        .contains(&0)
        {
            return Err(AppError::Config(
                "monster intervals and timeouts must be greater than zero".into(),
            ));
        }

        Ok(Self {
            host,
            port,
            game_server_host,
            game_server_port,
            state_file: PathBuf::from(
                env_value("MONSTER_STATE_FILE")?.unwrap_or_else(|| "saves/monsters.json".into()),
            ),
            spawn_interval: Duration::from_secs(spawn_interval_seconds),
            target_fill_percentage: env_number("MONSTER_TARGET_FILL_PERCENTAGE", 20_usize)?,
            max_monsters_per_region: env_number("MONSTER_MAX_PER_REGION", 100_usize)?,
            min_level,
            max_level,
            respawn_cooldown: Duration::from_secs(respawn_cooldown_seconds),
            respawn_queue_tick: Duration::from_secs(respawn_queue_tick_seconds),
            respawn_task_timeout: Duration::from_secs(respawn_task_timeout_seconds),
            max_respawns_per_tick: env_number("MONSTER_MAX_RESPAWNS_PER_TICK", 10_usize)?,
        })
    }
}

fn parse_http_endpoint(value: &str) -> Result<(String, u16), AppError> {
    let without_scheme = value
        .strip_prefix("http://")
        .ok_or_else(|| AppError::Config("GAME_SERVER_URL must use http://".into()))?;
    let authority = without_scheme.strip_suffix('/').unwrap_or(without_scheme);
    if authority.is_empty() || authority.contains('/') {
        return Err(AppError::Config(
            "GAME_SERVER_URL must contain only an http host and optional port".into(),
        ));
    }

    let (host, port) = match authority.rsplit_once(':') {
        Some((host, port)) => {
            let port = port.parse::<u16>().map_err(|error| {
                AppError::Config(format!("GAME_SERVER_URL contains an invalid port: {error}"))
            })?;
            (host, port)
        }
        None => (authority, 80),
    };
    if host.is_empty() || port == 0 {
        return Err(AppError::Config("GAME_SERVER_URL is invalid".into()));
    }
    Ok((host.to_owned(), port))
}

fn env_number<T>(name: &str, default: T) -> Result<T, AppError>
where
    T: std::str::FromStr + Copy,
    T::Err: std::fmt::Display,
{
    match env_value(name)? {
        Some(value) => value.parse::<T>().map_err(|error| {
            AppError::Config(format!("{name} must be a valid number, got '{value}': {error}"))
        }),
        None => Ok(default),
    }
}

fn env_value(name: &str) -> Result<Option<String>, AppError> {
    match env::var(name) {
        Ok(value) if value.trim().is_empty() => Err(AppError::Config(format!(
            "{name} cannot be empty when it is set"
        ))),
        Ok(value) => Ok(Some(value.trim().to_owned())),
        Err(env::VarError::NotPresent) => Ok(None),
        Err(error) => Err(AppError::Config(format!("{name} cannot be read: {error}"))),
    }
}
