use std::{
    collections::{HashMap, HashSet},
    path::PathBuf,
    sync::{
        Arc,
        atomic::{AtomicU64, Ordering},
    },
    time::{SystemTime, UNIX_EPOCH},
};

use axum::{
    Json,
    extract::{Path, State},
    http::StatusCode,
    response::{IntoResponse, Response},
};
use serde::{Deserialize, Serialize};
use tokio::{
    fs,
    io::{AsyncReadExt, AsyncWriteExt},
    net::TcpStream,
    sync::RwLock,
    time,
};
use tracing::{debug, error, info, warn};

use crate::{api::ApiError, config::Config};

#[derive(Clone)]
pub struct MonsterService {
    config: Arc<Config>,
    state: Arc<RwLock<PersistedState>>,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct Monster {
    pub id: u64,
    pub region_key: String,
    pub cell_key: String,
    pub level: u8,
    pub spawned_at: u64,
    #[serde(default)]
    pub troops: MonsterTroops,
}

#[derive(Clone, Debug, Default, PartialEq, Eq, Serialize, Deserialize)]
pub struct MonsterTroops {
    pub porter: u32,
    pub warrior: u32,
    pub horseman: u32,
    pub archer: u32,
    pub flying: u32,
}

impl MonsterTroops {
    fn is_empty(&self) -> bool {
        self.porter == 0
            && self.warrior == 0
            && self.horseman == 0
            && self.archer == 0
            && self.flying == 0
    }

    fn is_not_greater_than(&self, other: &Self) -> bool {
        self.porter <= other.porter
            && self.warrior <= other.warrior
            && self.horseman <= other.horseman
            && self.archer <= other.archer
            && self.flying <= other.flying
    }
}

#[derive(Serialize)]
pub struct MonsterSummary {
    id: u64,
    region_key: String,
    cell_key: String,
    level: u8,
    spawned_at: u64,
}

impl From<&Monster> for MonsterSummary {
    fn from(monster: &Monster) -> Self {
        Self {
            id: monster.id,
            region_key: monster.region_key.clone(),
            cell_key: monster.cell_key.clone(),
            level: monster.level,
            spawned_at: monster.spawned_at,
        }
    }
}

#[derive(Clone, Debug, Serialize, Deserialize)]
struct RespawnTask {
    id: u64,
    region_key: String,
    death_cell_key: String,
    level: u8,
    died_at: u64,
    expires_at: u64,
}

#[derive(Clone, Debug, Default, Serialize, Deserialize)]
struct PersistedState {
    next_monster_id: u64,
    next_respawn_task_id: u64,
    monsters: Vec<Monster>,
    respawn_tasks: Vec<RespawnTask>,
}

#[derive(Debug, Deserialize)]
struct RegionsResponse {
    regions: Vec<RegionSnapshot>,
}

#[derive(Clone, Debug, Deserialize)]
struct RegionSnapshot {
    key: String,
    cell_keys: Vec<String>,
    occupied_cell_keys: Vec<String>,
}

#[derive(Serialize)]
pub struct MonstersResponse {
    monsters: Vec<MonsterSummary>,
}

#[derive(Serialize)]
pub struct GenerationResponse {
    success: bool,
    spawned: usize,
}

#[derive(Serialize)]
pub struct DeathResponse {
    success: bool,
    respawn_at: u64,
    expires_at: u64,
}

#[derive(Deserialize)]
pub struct BattleResultRequest {
    expected_troops: MonsterTroops,
    remaining_troops: MonsterTroops,
}

#[derive(Serialize)]
pub struct BattleResultResponse {
    success: bool,
    defeated: bool,
    troops: MonsterTroops,
}

enum BattleResultError {
    NotFound,
    Conflict,
    InvalidTroops,
}

impl MonsterService {
    pub async fn load(config: Config) -> Result<Self, String> {
        let mut state = load_state(&config.state_file).await?;
        for monster in &mut state.monsters {
            if monster.troops.is_empty() {
                monster.troops = monster_troops_for_level(monster.level);
            }
        }
        Ok(Self {
            config: Arc::new(config),
            state: Arc::new(RwLock::new(state)),
        })
    }

    pub fn start_workers(&self) {
        let spawn_service = self.clone();
        tokio::spawn(async move {
            let mut first_attempt = true;
            loop {
                match spawn_service.reconcile_regions().await {
                    Ok(spawned) => {
                        if spawned > 0 {
                            info!(event = "monster.spawned", count = spawned, "initial generation completed");
                        }
                        break;
                    }
                    Err(error) => {
                        if first_attempt {
                            warn!(%error, "initial monster generation failed; retrying");
                            first_attempt = false;
                        } else {
                            debug!(%error, "initial monster generation retry failed");
                        }
                        time::sleep(std::time::Duration::from_secs(2)).await;
                    }
                }
            }

            let mut interval = time::interval(spawn_service.config.spawn_interval);
            interval.tick().await;
            loop {
                interval.tick().await;
                match spawn_service.reconcile_regions().await {
                    Ok(spawned) if spawned > 0 => {
                        info!(event = "monster.spawned", count = spawned, "generation cycle completed");
                    }
                    Ok(_) => {}
                    Err(error) => warn!(%error, "monster generation cycle failed"),
                }
            }
        });

        let respawn_service = self.clone();
        tokio::spawn(async move {
            let mut interval = time::interval(respawn_service.config.respawn_queue_tick);
            interval.tick().await;
            loop {
                interval.tick().await;
                match respawn_service.process_respawn_queue().await {
                    Ok(spawned) if spawned > 0 => {
                        info!(event = "monster.spawned", count = spawned, "respawn cycle completed");
                    }
                    Ok(_) => {}
                    Err(error) => warn!(%error, "monster respawn queue cycle failed"),
                }
            }
        });
    }

    async fn fetch_regions(&self) -> Result<Vec<RegionSnapshot>, String> {
        let mut stream = TcpStream::connect((
            self.config.game_server_host.as_str(),
            self.config.game_server_port,
        ))
            .await
            .map_err(|error| format!("cannot connect to game-server: {error}"))?;
        let request = format!(
            "GET /api/internal/monster-regions HTTP/1.1\r\nHost: {}:{}\r\nAccept: application/json\r\nConnection: close\r\n\r\n",
            self.config.game_server_host, self.config.game_server_port
        );
        stream
            .write_all(request.as_bytes())
            .await
            .map_err(|error| format!("cannot request region snapshot: {error}"))?;

        let mut response = Vec::new();
        stream
            .read_to_end(&mut response)
            .await
            .map_err(|error| format!("cannot read region snapshot: {error}"))?;
        let separator = response
            .windows(4)
            .position(|window| window == b"\r\n\r\n")
            .ok_or_else(|| "game-server returned an invalid HTTP response".to_owned())?;
        let headers = std::str::from_utf8(&response[..separator])
            .map_err(|error| format!("game-server returned invalid HTTP headers: {error}"))?;
        let status_ok = headers
            .lines()
            .next()
            .is_some_and(|line| line.starts_with("HTTP/1.1 200") || line.starts_with("HTTP/1.0 200"));
        if !status_ok {
            return Err(format!(
                "region snapshot returned an error: {}",
                headers.lines().next().unwrap_or("unknown HTTP status")
            ));
        }

        serde_json::from_slice::<RegionsResponse>(&response[separator + 4..])
            .map(|payload| payload.regions)
            .map_err(|error| format!("invalid region snapshot: {error}"))
    }

    pub async fn monsters(&self) -> Vec<Monster> {
        self.state.read().await.monsters.clone()
    }

    pub async fn reconcile_regions(&self) -> Result<usize, String> {
        let regions = self.fetch_regions().await?;
        let now = unix_time();
        let mut state = self.state.write().await;
        let mut spawned = 0;
        let region_cells = regions
            .iter()
            .map(|region| {
                (
                    region.key.as_str(),
                    (
                        region
                            .cell_keys
                            .iter()
                            .map(String::as_str)
                            .collect::<HashSet<_>>(),
                        region
                            .occupied_cell_keys
                            .iter()
                            .map(String::as_str)
                            .collect::<HashSet<_>>(),
                    ),
                )
            })
            .collect::<HashMap<_, _>>();
        state.monsters.retain(|monster| {
            region_cells
                .get(monster.region_key.as_str())
                .is_some_and(|(valid, occupied)| {
                    valid.contains(monster.cell_key.as_str())
                        && !occupied.contains(monster.cell_key.as_str())
                })
        });
        let monster_cells_index = monster_cells_by_region(&state.monsters);

        for region in &regions {
            let occupied = region
                .occupied_cell_keys
                .iter()
                .map(String::as_str)
                .collect::<HashSet<_>>();
            let free_cells = region
                .cell_keys
                .iter()
                .filter(|cell| !occupied.contains(cell.as_str()))
                .count();
            let target = self.target_for(free_cells);
            let pending_respawns = state
                .respawn_tasks
                .iter()
                .filter(|task| task.region_key == region.key && task.expires_at > now)
                .count();
            let effective_target = target.saturating_sub(pending_respawns);
            let monster_cells = monster_cells_index.get(&region.key);
            let current = monster_cells.map_or(0, HashSet::len);
            let missing = effective_target.saturating_sub(current);
            let mut available_cells = region
                .cell_keys
                .iter()
                .filter(|cell| {
                    !occupied.contains(cell.as_str())
                        && !monster_cells
                            .is_some_and(|cells| cells.contains(cell.as_str()))
                })
                .cloned()
                .collect::<Vec<_>>();

            for _ in 0..missing {
                if available_cells.is_empty() {
                    break;
                }
                let cell_index = pseudo_random(available_cells.len());
                let cell_key = available_cells.swap_remove(cell_index);
                let level = self.random_level();
                spawn_monster(&mut state, &region.key, cell_key, level, now);
                spawned += 1;
            }
        }

        persist_locked(&self.config.state_file, &state).await?;
        Ok(spawned)
    }

    pub async fn process_respawn_queue(&self) -> Result<usize, String> {
        let regions = self.fetch_regions().await?;
        let regions = regions
            .into_iter()
            .map(|region| (region.key.clone(), region))
            .collect::<HashMap<_, _>>();
        let now = unix_time();
        let mut state = self.state.write().await;

        // Истёкшие задачи удаляются молча: монстр больше не возрождается.
        state.respawn_tasks.retain(|task| task.expires_at > now);
        let mut spawned = 0;
        let region_cells = regions
            .values()
            .map(|region| {
                (
                    region.key.as_str(),
                    (
                        region
                            .cell_keys
                            .iter()
                            .map(String::as_str)
                            .collect::<HashSet<_>>(),
                        region
                            .occupied_cell_keys
                            .iter()
                            .map(String::as_str)
                            .collect::<HashSet<_>>(),
                    ),
                )
            })
            .collect::<HashMap<_, _>>();
        state.monsters.retain(|monster| {
            region_cells
                .get(monster.region_key.as_str())
                .is_some_and(|(valid, occupied)| {
                    valid.contains(monster.cell_key.as_str())
                        && !occupied.contains(monster.cell_key.as_str())
                })
        });
        let monster_cells_index = monster_cells_by_region(&state.monsters);

        for (region_key, region) in &regions {
            let occupied = region
                .occupied_cell_keys
                .iter()
                .map(String::as_str)
                .collect::<HashSet<_>>();
            let free_cells = region
                .cell_keys
                .iter()
                .filter(|cell| !occupied.contains(cell.as_str()))
                .count();
            let target = self.target_for(free_cells);
            let monster_cells = monster_cells_index.get(region_key);
            let mut current = monster_cells.map_or(0, HashSet::len);
            let mut available_cells = region
                .cell_keys
                .iter()
                .filter(|cell| {
                    !occupied.contains(cell.as_str())
                        && !monster_cells
                            .is_some_and(|cells| cells.contains(cell.as_str()))
                })
                .cloned()
                .collect::<Vec<_>>();

            let mut eligible = state
                .respawn_tasks
                .iter()
                .filter(|task| {
                    task.region_key == *region_key
                        && task.died_at + self.config.respawn_cooldown.as_secs() <= now
                        && now < task.expires_at
                })
                .map(|task| (task.id, task.died_at))
                .collect::<Vec<_>>();
            eligible.sort_by_key(|(_, died_at)| *died_at);

            for (task_id, _) in eligible
                .into_iter()
                .take(self.config.max_respawns_per_tick)
            {
                if current >= target {
                    break;
                }

                let Some(task_index) = state
                    .respawn_tasks
                    .iter()
                    .position(|task| task.id == task_id)
                else {
                    continue;
                };
                let task = state.respawn_tasks[task_index].clone();
                let eligible_cells = available_cells
                    .iter()
                    .enumerate()
                    .filter(|(_, cell)| cell.as_str() != task.death_cell_key.as_str())
                    .map(|(index, _)| index)
                    .collect::<Vec<_>>();
                if eligible_cells.is_empty() {
                    continue;
                }
                let eligible_index = pseudo_random(eligible_cells.len());
                let cell_index = eligible_cells[eligible_index];
                let cell_key = available_cells.swap_remove(cell_index);

                state.respawn_tasks.remove(task_index);
                spawn_monster(&mut state, region_key, cell_key, task.level, now);
                current += 1;
                spawned += 1;
            }
        }

        persist_locked(&self.config.state_file, &state).await?;
        Ok(spawned)
    }

    pub async fn register_death(&self, monster_id: u64) -> Result<(u64, u64), ()> {
        let now = unix_time();
        let expires_at = now + self.config.respawn_task_timeout.as_secs();
        let respawn_at = now + self.config.respawn_cooldown.as_secs();
        let mut state = self.state.write().await;
        let Some(index) = state
            .monsters
            .iter()
            .position(|monster| monster.id == monster_id)
        else {
            return Err(());
        };
        let monster = state.monsters.remove(index);
        let task_id = next_id(&mut state.next_respawn_task_id);
        state.respawn_tasks.push(RespawnTask {
            id: task_id,
            region_key: monster.region_key.clone(),
            death_cell_key: monster.cell_key.clone(),
            level: monster.level,
            died_at: now,
            expires_at,
        });

        if let Err(error) = persist_locked(&self.config.state_file, &state).await {
            error!(%error, monster_id, "cannot persist monster death");
        }
        info!(event = "monster.died", monster_id, region = %monster.region_key, cell = %monster.cell_key);
        Ok((respawn_at, expires_at))
    }

    async fn apply_battle_result(
        &self,
        monster_id: u64,
        expected_troops: MonsterTroops,
        remaining_troops: MonsterTroops,
    ) -> Result<bool, BattleResultError> {
        if !remaining_troops.is_not_greater_than(&expected_troops) {
            return Err(BattleResultError::InvalidTroops);
        }

        let now = unix_time();
        let mut state = self.state.write().await;
        let Some(index) = state
            .monsters
            .iter()
            .position(|monster| monster.id == monster_id)
        else {
            return Err(BattleResultError::NotFound);
        };
        if state.monsters[index].troops != expected_troops {
            return Err(BattleResultError::Conflict);
        }

        let defeated = remaining_troops.is_empty();
        if defeated {
            let monster = state.monsters.remove(index);
            let task_id = next_id(&mut state.next_respawn_task_id);
            state.respawn_tasks.push(RespawnTask {
                id: task_id,
                region_key: monster.region_key.clone(),
                death_cell_key: monster.cell_key.clone(),
                level: monster.level,
                died_at: now,
                expires_at: now + self.config.respawn_task_timeout.as_secs(),
            });
            info!(event = "monster.died", monster_id, region = %monster.region_key, cell = %monster.cell_key);
        } else {
            state.monsters[index].troops = remaining_troops;
        }

        if let Err(error) = persist_locked(&self.config.state_file, &state).await {
            error!(%error, monster_id, "cannot persist monster battle result");
        }
        Ok(defeated)
    }

    fn target_for(&self, free_cells: usize) -> usize {
        (free_cells * self.config.target_fill_percentage / 100)
            .min(self.config.max_monsters_per_region)
    }

    fn random_level(&self) -> u8 {
        let roll = pseudo_random(100);
        let weighted_level = match roll {
            0..=29 => 1,
            30..=59 => 2,
            60..=79 => 3,
            80..=91 => 4,
            _ => 5,
        };
        weighted_level.clamp(self.config.min_level, self.config.max_level)
    }
}

pub async fn list(State(service): State<MonsterService>) -> Json<MonstersResponse> {
    Json(MonstersResponse {
        monsters: service
            .monsters()
            .await
            .iter()
            .map(MonsterSummary::from)
            .collect(),
    })
}

pub async fn get_one(
    State(service): State<MonsterService>,
    Path(monster_id): Path<u64>,
) -> Response {
    let monster = service
        .state
        .read()
        .await
        .monsters
        .iter()
        .find(|monster| monster.id == monster_id)
        .cloned();

    match monster {
        Some(monster) => Json(monster).into_response(),
        None => ApiError::new("MONSTER_NOT_FOUND", "Monster not found")
            .response(StatusCode::NOT_FOUND),
    }
}

pub async fn generate(State(service): State<MonsterService>) -> Response {
    match service.reconcile_regions().await {
        Ok(spawned) => Json(GenerationResponse {
            success: true,
            spawned,
        })
        .into_response(),
        Err(error) => {
            warn!(%error, "manual monster generation failed");
            ApiError::new("GENERATION_FAILED", "Monster generation failed")
                .response(StatusCode::SERVICE_UNAVAILABLE)
        }
    }
}

pub async fn died(
    State(service): State<MonsterService>,
    Path(monster_id): Path<u64>,
) -> Response {
    match service.register_death(monster_id).await {
        Ok((respawn_at, expires_at)) => (
            StatusCode::ACCEPTED,
            Json(DeathResponse {
                success: true,
                respawn_at,
                expires_at,
            }),
        )
            .into_response(),
        Err(()) => ApiError::new("MONSTER_NOT_FOUND", "Monster not found")
            .response(StatusCode::NOT_FOUND),
    }
}

pub async fn apply_battle_result(
    State(service): State<MonsterService>,
    Path(monster_id): Path<u64>,
    Json(request): Json<BattleResultRequest>,
) -> Response {
    let remaining_troops = request.remaining_troops.clone();
    match service
        .apply_battle_result(
            monster_id,
            request.expected_troops,
            request.remaining_troops,
        )
        .await
    {
        Ok(defeated) => Json(BattleResultResponse {
            success: true,
            defeated,
            troops: remaining_troops,
        })
        .into_response(),
        Err(BattleResultError::NotFound) => {
            ApiError::new("MONSTER_NOT_FOUND", "Monster not found")
                .response(StatusCode::NOT_FOUND)
        }
        Err(BattleResultError::Conflict) => ApiError::new(
            "MONSTER_TROOPS_CHANGED",
            "Monster troops changed; repeat the attack",
        )
        .response(StatusCode::CONFLICT),
        Err(BattleResultError::InvalidTroops) => ApiError::new(
            "INVALID_MONSTER_TROOPS",
            "Remaining troops cannot exceed expected troops",
        )
        .response(StatusCode::BAD_REQUEST),
    }
}

fn monster_cells_by_region(monsters: &[Monster]) -> HashMap<String, HashSet<String>> {
    let mut index = HashMap::<String, HashSet<String>>::new();
    for monster in monsters {
        index
            .entry(monster.region_key.clone())
            .or_default()
            .insert(monster.cell_key.clone());
    }
    index
}

fn pseudo_random(upper_bound: usize) -> usize {
    static SEQUENCE: AtomicU64 = AtomicU64::new(0);
    let time_seed = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default()
        .as_nanos() as u64;
    let mut value = time_seed
        ^ SEQUENCE
            .fetch_add(1, Ordering::Relaxed)
            .wrapping_mul(0x9E37_79B9_7F4A_7C15);
    value ^= value >> 12;
    value ^= value << 25;
    value ^= value >> 27;
    (value as usize) % upper_bound
}

fn spawn_monster(
    state: &mut PersistedState,
    region_key: &str,
    cell_key: String,
    level: u8,
    spawned_at: u64,
) {
    let id = next_id(&mut state.next_monster_id);
    debug!(event = "monster.spawned", id, region = region_key, cell = %cell_key, level);
    state.monsters.push(Monster {
        id,
        region_key: region_key.to_owned(),
        cell_key,
        level,
        spawned_at,
        troops: monster_troops_for_level(level),
    });
}

fn monster_troops_for_level(level: u8) -> MonsterTroops {
    let multiplier = match level.clamp(1, 5) {
        1 => 1,
        2 => 3,
        3 => 6,
        4 => 9,
        _ => 16,
    };

    MonsterTroops {
        porter: 50 * multiplier,
        warrior: 20 * multiplier,
        horseman: 15 * multiplier,
        archer: 25 * multiplier,
        flying: 15 * multiplier,
    }
}

fn next_id(value: &mut u64) -> u64 {
    *value = value.saturating_add(1);
    *value
}

fn unix_time() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default()
        .as_secs()
}

async fn load_state(path: &PathBuf) -> Result<PersistedState, String> {
    match fs::read(path).await {
        Ok(bytes) => serde_json::from_slice(&bytes)
            .map_err(|error| format!("cannot parse state file '{}': {error}", path.display())),
        Err(error) if error.kind() == std::io::ErrorKind::NotFound => Ok(PersistedState::default()),
        Err(error) => Err(format!("cannot read state file '{}': {error}", path.display())),
    }
}

async fn persist_locked(path: &PathBuf, state: &PersistedState) -> Result<(), String> {
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent)
            .await
            .map_err(|error| format!("cannot create state directory: {error}"))?;
    }
    let data = serde_json::to_vec_pretty(state)
        .map_err(|error| format!("cannot serialize monster state: {error}"))?;
    fs::write(path, data)
        .await
        .map_err(|error| format!("cannot write state file: {error}"))
}
