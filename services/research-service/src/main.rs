//! Durable, player-keyed research timer queue. Only the authoritative Node
//! gateway commits game state; this service schedules due jobs and fences leases.
use axum::{
    Json, Router,
    extract::{DefaultBodyLimit, Path, State},
    http::{HeaderMap, StatusCode},
    routing::{get, post, put},
};
use serde::{Deserialize, Serialize};
use std::{
    collections::{BTreeMap, BTreeSet},
    env, fs,
    io::{self, Write},
    net::{Ipv4Addr, SocketAddrV4},
    path::{Path as FsPath, PathBuf},
    sync::Arc,
    time::{SystemTime, UNIX_EPOCH},
};
use tokio::sync::Mutex;

const VERSION: u32 = 1;
const LEASE_MS: u64 = 15_000;
const LIMIT: usize = 128;
const MAX_JOBS: usize = 100_000;
const JS_MAX: u64 = 9_007_199_254_740_991;
type Error = (StatusCode, &'static str);
const BAD: Error = (StatusCode::BAD_REQUEST, "Invalid research job");
const FULL: Error = (StatusCode::SERVICE_UNAVAILABLE, "Research queue full");
const STORAGE: Error = (
    StatusCode::SERVICE_UNAVAILABLE,
    "Research queue storage unavailable",
);
const STALE: Error = (StatusCode::CONFLICT, "Research lease expired or replaced");
const DENIED: Error = (StatusCode::UNAUTHORIZED, "Research gateway key required");
fn now_ms() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default()
        .as_millis() as u64
}
fn valid_id(id: u64) -> bool {
    id > 0 && id <= JS_MAX
}
fn valid_due(due: u64) -> bool {
    due <= JS_MAX
}
#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
struct Lease {
    token: u64,
    until: u64,
}
#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
struct Job {
    due: u64,
    lease: Option<Lease>,
}
impl Job {
    fn available(&self) -> u64 {
        self.lease.as_ref().map_or(self.due, |l| l.until)
    }
}
#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
struct Snapshot {
    version: u32,
    serial: u64,
    jobs: BTreeMap<u64, Job>,
}
impl Default for Snapshot {
    fn default() -> Self {
        Self {
            version: VERSION,
            serial: 0,
            jobs: BTreeMap::new(),
        }
    }
}
#[derive(Clone, Default)]
struct Queue {
    snapshot: Snapshot,
    ready: BTreeSet<(u64, u64)>,
}
impl Queue {
    fn load(path: &FsPath) -> io::Result<Self> {
        let snapshot: Snapshot = match fs::read(path) {
            Ok(raw) => serde_json::from_slice(&raw).map_err(io::Error::other)?,
            Err(e) if e.kind() == io::ErrorKind::NotFound => Snapshot::default(),
            Err(e) => return Err(e),
        };
        let invalid = snapshot.version != VERSION
            || snapshot.jobs.len() > MAX_JOBS
            || snapshot.jobs.iter().any(|(id, j)| {
                !valid_id(*id)
                    || !valid_due(j.due)
                    || j.lease.as_ref().is_some_and(|l| {
                        !valid_due(l.until) || l.token == 0 || l.token > snapshot.serial
                    })
            });
        if invalid {
            return Err(io::Error::other("Invalid saved research queue"));
        }
        let ready = snapshot
            .jobs
            .iter()
            .map(|(id, j)| (j.available(), *id))
            .collect();
        Ok(Self { snapshot, ready })
    }
    fn remove(&mut self, id: u64) {
        if let Some(job) = self.snapshot.jobs.remove(&id) {
            self.ready.remove(&(job.available(), id));
        }
    }
    fn insert(&mut self, id: u64, job: Job) {
        self.remove(id);
        self.ready.insert((job.available(), id));
        self.snapshot.jobs.insert(id, job);
    }
    fn upsert(&mut self, id: u64, due: Option<u64>) -> Result<bool, Error> {
        if !valid_id(id) || due.is_some_and(|t| !valid_due(t)) {
            return Err(BAD);
        }
        match due {
            None => {
                let changed = self.snapshot.jobs.contains_key(&id);
                self.remove(id);
                Ok(changed)
            }
            Some(t) => {
                if self
                    .snapshot
                    .jobs
                    .get(&id)
                    .is_some_and(|j| j.lease.is_none() && j.due == t)
                {
                    return Ok(false);
                }
                if !self.snapshot.jobs.contains_key(&id) && self.snapshot.jobs.len() >= MAX_JOBS {
                    return Err(FULL);
                }
                self.insert(
                    id,
                    Job {
                        due: t,
                        lease: None,
                    },
                );
                Ok(true)
            }
        }
    }
    fn reconcile(&mut self, jobs: Vec<Scheduled>) -> Result<(), Error> {
        if jobs.len() > MAX_JOBS {
            return Err(FULL);
        }
        let mut replacement = BTreeMap::new();
        for j in jobs {
            if !valid_id(j.profile_id)
                || !valid_due(j.due_at)
                || replacement
                    .insert(
                        j.profile_id,
                        Job {
                            due: j.due_at,
                            lease: None,
                        },
                    )
                    .is_some()
            {
                return Err(BAD);
            }
        }
        self.ready = replacement.iter().map(|(id, j)| (j.due, *id)).collect();
        self.snapshot.jobs = replacement;
        Ok(())
    }
    fn claim(&mut self, limit: usize, now: u64) -> Result<Claims, Error> {
        if !(1..=LIMIT).contains(&limit) {
            return Err(BAD);
        }
        let ids: Vec<_> = self
            .ready
            .range(..=(now, u64::MAX))
            .take(limit)
            .map(|p| p.1)
            .collect();
        let mut jobs = Vec::with_capacity(ids.len());
        for id in ids {
            let due = self.snapshot.jobs[&id].due;
            self.snapshot.serial = self.snapshot.serial.checked_add(1).ok_or(STORAGE)?;
            let token = self.snapshot.serial;
            self.insert(
                id,
                Job {
                    due,
                    lease: Some(Lease {
                        token,
                        until: now.saturating_add(LEASE_MS),
                    }),
                },
            );
            jobs.push(Claimed {
                profile_id: id,
                due_at: due,
                token: token.to_string(),
            });
        }
        Ok(Claims {
            jobs,
            next_due_at: self.ready.first().map(|p| p.0),
        })
    }
    fn ack(&mut self, id: u64, req: Ack, now: u64) -> Result<(), Error> {
        if !valid_id(id) || req.due_at.is_some_and(|t| !valid_due(t)) {
            return Err(BAD);
        }
        let token = req.token.parse::<u64>().map_err(|_| BAD)?;
        if self
            .snapshot
            .jobs
            .get(&id)
            .and_then(|j| j.lease.as_ref())
            .is_none_or(|lease| lease.token != token || lease.until <= now)
        {
            return Err(STALE);
        }
        self.upsert(id, req.due_at)?;
        Ok(())
    }
}

fn save(path: &FsPath, snapshot: &Snapshot) -> io::Result<()> {
    if let Some(parent) = path.parent().filter(|p| !p.as_os_str().is_empty()) {
        fs::create_dir_all(parent)?;
    }
    // Same-directory temporary file, fsync before atomic replacement. A failed
    // write/rename leaves the previous committed state; never truncate it.
    let mut name = path.as_os_str().to_os_string();
    name.push(format!(".{}.tmp", std::process::id()));
    let temp = PathBuf::from(name);
    let result = (|| {
        let raw = serde_json::to_vec(snapshot).map_err(io::Error::other)?;
        let mut file = fs::File::create(&temp)?;
        file.write_all(&raw)?;
        file.sync_all()?;
        drop(file);
        fs::rename(&temp, path)?;
        #[cfg(unix)]
        if let Some(parent) = path.parent().filter(|p| !p.as_os_str().is_empty()) {
            // Best-effort directory durability after rename; state now committed.
            let _ = fs::File::open(parent).and_then(|f| f.sync_all());
        }
        Ok(())
    })();
    if result.is_err() {
        let _ = fs::remove_file(temp);
    }
    result
}
#[derive(Clone)]
struct App {
    state_file: PathBuf,
    key_file: PathBuf,
    explicit_key: Option<String>,
    queue: Arc<Mutex<Queue>>,
}
fn valid_key(k: &str) -> bool {
    k.len() == 64 && k.bytes().all(|c| c.is_ascii_hexdigit())
}
impl App {
    fn load(
        state_file: PathBuf,
        key_file: PathBuf,
        explicit_key: Option<String>,
    ) -> io::Result<Self> {
        if explicit_key.as_ref().is_some_and(|k| !valid_key(k)) {
            return Err(io::Error::other("Invalid RESEARCH_SERVICE_KEY"));
        }
        let queue = Arc::new(Mutex::new(Queue::load(&state_file)?));
        Ok(Self {
            state_file,
            key_file,
            explicit_key,
            queue,
        })
    }
    async fn authorize(&self, headers: &HeaderMap) -> Result<(), Error> {
        let presented = headers
            .get("x-research-key")
            .and_then(|v| v.to_str().ok())
            .filter(|v| valid_key(v))
            .ok_or(DENIED)?;
        let raw = match &self.explicit_key {
            Some(k) => k.clone(),
            None => tokio::fs::read_to_string(&self.key_file)
                .await
                .map_err(|_| DENIED)?,
        };
        let key = raw.trim();
        if !valid_key(key)
            || presented
                .bytes()
                .zip(key.bytes())
                .fold(0u8, |d, (a, b)| d | (a ^ b))
                != 0
        {
            return Err(DENIED);
        }
        Ok(())
    }
    fn commit(&self, original: &mut Queue, replacement: Queue) -> Result<(), Error> {
        save(&self.state_file, &replacement.snapshot).map_err(|e| {
            eprintln!("Research queue save failed: {}", e.kind());
            STORAGE
        })?;
        *original = replacement;
        Ok(())
    }
}
fn required_nullable<'de, D: serde::Deserializer<'de>>(d: D) -> Result<Option<u64>, D::Error> {
    Option::deserialize(d)
}
#[derive(Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
struct Due {
    #[serde(deserialize_with = "required_nullable")]
    due_at: Option<u64>,
}
#[derive(Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
struct Scheduled {
    profile_id: u64,
    due_at: u64,
}
#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct Reconcile {
    jobs: Vec<Scheduled>,
}
#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct Claim {
    limit: usize,
}
#[derive(Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
struct Ack {
    token: String,
    #[serde(deserialize_with = "required_nullable")]
    due_at: Option<u64>,
}
#[derive(Serialize, Deserialize, Debug)]
#[serde(rename_all = "camelCase")]
struct Claimed {
    profile_id: u64,
    due_at: u64,
    token: String,
}
#[derive(Serialize, Deserialize, Debug)]
#[serde(rename_all = "camelCase")]
struct Claims {
    jobs: Vec<Claimed>,
    next_due_at: Option<u64>,
}
#[derive(Serialize)]
struct Success {
    success: bool,
}
fn ok() -> Json<Success> {
    Json(Success { success: true })
}
async fn upsert(
    State(app): State<App>,
    Path(id): Path<u64>,
    headers: HeaderMap,
    Json(req): Json<Due>,
) -> Result<Json<Success>, Error> {
    app.authorize(&headers).await?;
    let mut queue = app.queue.lock().await;
    let mut updated = queue.clone();
    if updated.upsert(id, req.due_at)? {
        app.commit(&mut queue, updated)?;
    }
    Ok(ok())
}
async fn reconcile(
    State(app): State<App>,
    headers: HeaderMap,
    Json(req): Json<Reconcile>,
) -> Result<Json<Success>, Error> {
    app.authorize(&headers).await?;
    let mut queue = app.queue.lock().await;
    let mut updated = queue.clone();
    updated.reconcile(req.jobs)?;
    app.commit(&mut queue, updated)?;
    Ok(ok())
}
async fn claim(
    State(app): State<App>,
    headers: HeaderMap,
    Json(req): Json<Claim>,
) -> Result<Json<Claims>, Error> {
    app.authorize(&headers).await?;
    if !(1..=LIMIT).contains(&req.limit) {
        return Err(BAD);
    }
    let mut queue = app.queue.lock().await;
    let now = now_ms();
    let next = queue.ready.first().map(|p| p.0);
    // Idle claim is constant/logarithmic, no snapshot clone, read or write.
    if next.is_none_or(|due| due > now) {
        return Ok(Json(Claims {
            jobs: Vec::new(),
            next_due_at: next,
        }));
    }
    let mut updated = queue.clone();
    let found = updated.claim(req.limit, now)?;
    app.commit(&mut queue, updated)?;
    Ok(Json(found))
}
async fn ack(
    State(app): State<App>,
    Path(id): Path<u64>,
    headers: HeaderMap,
    Json(req): Json<Ack>,
) -> Result<Json<Success>, Error> {
    app.authorize(&headers).await?;
    let mut queue = app.queue.lock().await;
    let mut updated = queue.clone();
    updated.ack(id, req, now_ms())?;
    app.commit(&mut queue, updated)?;
    Ok(ok())
}
fn router(app: App) -> Router {
    Router::new()
        .route("/health",get(||async{Json(serde_json::json!({"status":"ok","service":"research-service","version":VERSION}))}))
        .route("/jobs/{id}",put(upsert)).route("/jobs/{id}/ack",post(ack))
        .route("/reconcile",post(reconcile)).route("/claim",post(claim))
        .layer(DefaultBodyLimit::max(8*1024*1024)).with_state(app)
}
#[tokio::main]
async fn main() -> Result<(), Box<dyn std::error::Error>> {
    let port = env::var("RESEARCH_SERVICE_PORT")
        .unwrap_or_else(|_| "8084".into())
        .parse()?;
    let app = App::load(
        env::var_os("RESEARCH_STATE_FILE")
            .map(PathBuf::from)
            .unwrap_or_else(|| "saves/research-jobs.json".into()),
        env::var_os("RESEARCH_KEY_FILE")
            .map(PathBuf::from)
            .unwrap_or_else(|| "saves/research.key".into()),
        env::var("RESEARCH_SERVICE_KEY").ok(),
    )?;
    let listener =
        tokio::net::TcpListener::bind(SocketAddrV4::new(Ipv4Addr::LOCALHOST, port)).await?;
    println!("research-service: {}", listener.local_addr()?);
    axum::serve(listener, router(app)).await?;
    Ok(())
}
#[cfg(test)]
mod tests;
