//! Loopback-only inbox storage. Only the authenticated Node gateway calls this API.
use axum::{
    Json, Router,
    extract::{DefaultBodyLimit, Path, State},
    http::{HeaderMap, StatusCode},
    routing::get,
};
use serde::{Deserialize, Serialize};
use std::{
    env, io,
    net::{Ipv4Addr, SocketAddrV4},
    path::PathBuf,
    sync::Arc,
};
use tokio::{fs, sync::Mutex};

#[derive(Clone)]
struct App {
    root: PathBuf,
    key_file: PathBuf,
    lock: Arc<Mutex<()>>,
}

#[derive(Clone, Debug, PartialEq, Deserialize, Serialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
struct Report {
    id: String,
    title: String,
    text: String,
    created_at: u64,
}

#[derive(Serialize, Deserialize)]
struct Reports {
    reports: Vec<Report>,
}

type Error = (StatusCode, &'static str);
const BAD: Error = (StatusCode::BAD_REQUEST, "Invalid report");
const STORAGE: Error = (
    StatusCode::INTERNAL_SERVER_ERROR,
    "Inbox storage unavailable",
);
const DENIED: Error = (StatusCode::UNAUTHORIZED, "Gateway key required");

fn valid_id(id: &str) -> bool {
    id.len() == 36
        && id.bytes().enumerate().all(|(i, c)| {
            if matches!(i, 8 | 13 | 18 | 23) {
                c == b'-'
            } else {
                c.is_ascii_digit() || (b'a'..=b'f').contains(&c)
            }
        })
}

impl App {
    async fn authorize(&self, headers: &HeaderMap) -> Result<(), Error> {
        let presented = headers
            .get("x-inbox-key")
            .and_then(|v| v.to_str().ok())
            .ok_or(DENIED)?;
        let key = fs::read_to_string(&self.key_file)
            .await
            .map_err(|_| DENIED)?;
        let key = key.trim();
        if key.len() != 64
            || presented.len() != 64
            || !key
                .as_bytes()
                .iter()
                .zip(presented.bytes())
                .fold(0u8, |d, (a, b)| d | (a ^ b))
                .eq(&0)
        {
            return Err(DENIED);
        }
        Ok(())
    }

    async fn read(&self, mailbox: &str) -> Result<Vec<Report>, Error> {
        let path = self.root.join(format!("{mailbox}.json"));
        match fs::read(path).await {
            Ok(raw) => serde_json::from_slice::<Vec<Report>>(&raw).map_err(|_| STORAGE),
            Err(e) if e.kind() == io::ErrorKind::NotFound => Ok(Vec::new()),
            Err(_) => Err(STORAGE),
        }
    }

    async fn list(&self, mailbox: &str) -> Result<Reports, Error> {
        if !valid_id(mailbox) {
            return Err(BAD);
        }
        let _guard = self.lock.lock().await;
        let mut reports = self.read(mailbox).await?;
        reports.truncate(200); // Limit the response, not the persisted history.
        Ok(Reports { reports })
    }

    async fn save(&self, mailbox: &str, report: Report) -> Result<StatusCode, Error> {
        if !valid_id(mailbox)
            || !valid_id(&report.id)
            || report.created_at == 0
            || report.title.trim().is_empty()
            || report.title.chars().count() > 256
            || report.text.trim().is_empty()
            || report.text.chars().count() > 4096
        {
            return Err(BAD);
        }
        let _guard = self.lock.lock().await;
        let mut reports = self.read(mailbox).await?;
        if let Some(old) = reports.iter().find(|r| r.id == report.id) {
            return if old == &report {
                Ok(StatusCode::NO_CONTENT)
            } else {
                Err((StatusCode::CONFLICT, "Report ID already exists"))
            };
        }
        reports.push(report);
        reports.sort_unstable_by(|a, b| {
            b.created_at
                .cmp(&a.created_at)
                .then_with(|| b.id.cmp(&a.id))
        });
        let tmp = self.root.join(format!("{mailbox}.tmp"));
        let target = self.root.join(format!("{mailbox}.json"));
        let data = serde_json::to_vec(&reports).map_err(|_| STORAGE)?;
        fs::create_dir_all(&self.root).await.map_err(|_| STORAGE)?;
        fs::write(&tmp, data).await.map_err(|_| STORAGE)?;
        fs::rename(tmp, target).await.map_err(|_| STORAGE)?;
        Ok(StatusCode::CREATED)
    }
}

async fn list(
    State(app): State<App>,
    Path(mailbox): Path<String>,
    headers: HeaderMap,
) -> Result<Json<Reports>, Error> {
    app.authorize(&headers).await?;
    app.list(&mailbox).await.map(Json)
}
async fn publish(
    State(app): State<App>,
    Path(mailbox): Path<String>,
    headers: HeaderMap,
    Json(report): Json<Report>,
) -> Result<StatusCode, Error> {
    app.authorize(&headers).await?;
    app.save(&mailbox, report).await
}
fn router(app: App) -> Router {
    let research = App { root: app.root.join("research"), ..app.clone() };
    let research_routes = Router::new()
        .route("/mailboxes/{mailbox}/research-reports", get(list).post(publish))
        .with_state(research);
    Router::new()
        .merge(research_routes)
        .route("/health", get(|| async { "ok" }))
        .route(
            "/mailboxes/{mailbox}/battle-reports",
            get(list).post(publish),
        )
        .layer(DefaultBodyLimit::max(32 * 1024))
        .with_state(app)
}
#[tokio::main]
async fn main() -> Result<(), Box<dyn std::error::Error>> {
    let port = env::var("INBOX_SERVICE_PORT")
        .unwrap_or_else(|_| "8083".into())
        .parse()?;
    let app = App {
        root: env::var_os("INBOX_DATA_DIR")
            .map(PathBuf::from)
            .unwrap_or_else(|| "saves/inbox".into()),
        key_file: env::var_os("INBOX_KEY_FILE")
            .map(PathBuf::from)
            .unwrap_or_else(|| "saves/inbox.key".into()),
        lock: Default::default(),
    };
    let listener =
        tokio::net::TcpListener::bind(SocketAddrV4::new(Ipv4Addr::LOCALHOST, port)).await?;
    println!("inbox-service: {}", listener.local_addr()?);
    axum::serve(listener, router(app)).await?;
    Ok(())
}

#[cfg(test)]
mod tests;
