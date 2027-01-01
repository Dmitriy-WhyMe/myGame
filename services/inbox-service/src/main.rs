//! Loopback-only inbox storage. Only the authenticated Node gateway calls this API.
use axum::{
    Json, Router,
    extract::{DefaultBodyLimit, Path, RawQuery, State},
    http::{HeaderMap, StatusCode},
    routing::{get, post},
};
use serde::{Deserialize, Serialize};
use std::{
    collections::BTreeSet,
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
    #[serde(skip_serializing_if = "Option::is_none")]
    filter: Option<BattleType>,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
enum BattleType {
    Monster,
    Player,
}

impl BattleType {
    fn parse(query: Option<&str>) -> Result<Option<Self>, Error> {
        match query {
            None | Some("") => Ok(None),
            Some("type=monster") => Ok(Some(Self::Monster)),
            Some("type=player") => Ok(Some(Self::Player)),
            _ => Err(BAD),
        }
    }
}

fn battle_location<'a>(line: &'a str, prefix: &str) -> Option<&'a str> {
    let (name, cell) = line.strip_prefix(prefix)?.rsplit_once(" (")?;
    if name.trim().is_empty() || name.contains(['\r', '\n', '\u{2028}', '\u{2029}']) {
        return None;
    }
    valid_cell(cell.strip_suffix(')')?).then_some(name)
}

// New reports declare their authoritative target type before any user-editable
// name. For legacy reports use only matching, canonical snapshot fields.
fn battle_type(report: &Report) -> Option<BattleType> {
    let mut lines = report.text.lines();
    let first = lines.next()?;
    match first {
        "Тип боя: Монстры" => return Some(BattleType::Monster),
        "Тип боя: Игроки" => return Some(BattleType::Player),
        _ => {}
    }
    let (outcome, title_target) = report.title.split_once(": ")?;
    if !matches!(
        outcome,
        "Победа" | "Поражение" | "Ничья" | "Бой не состоялся"
    ) {
        return None;
    }
    battle_location(first, "Откуда: ")?;
    let target = battle_location(lines.next()?, "Цель: ")?;
    if target != title_target {
        return None;
    }
    let details = lines.next()?;
    if details.trim().is_empty() {
        return None;
    }
    if outcome != "Бой не состоялся" {
        let rounds = details.strip_prefix("Раундов: ")?;
        if rounds != "0" && !positive_decimal(rounds) {
            return None;
        }
        for prefix in ["Атакующие: ", "Защитники: ", "Добыча: "] {
            if lines.next()?.strip_prefix(prefix)?.trim().is_empty() {
                return None;
            }
        }
    }
    let monster = target
        .strip_prefix("Логово [")
        .and_then(|n| n.strip_suffix(']'))
        .is_some_and(positive_decimal);
    Some(if monster {
        BattleType::Monster
    } else {
        BattleType::Player
    })
}

#[derive(Debug, Serialize, Deserialize)]
struct ResearchReports {
    reports: Vec<Report>,
    levels: BTreeSet<u64>,
    filter: Option<String>,
}

enum ResearchFilter {
    All,
    Found,
    Level(u64),
}

impl ResearchFilter {
    fn parse(query: Option<&str>) -> Result<Self, Error> {
        match query {
            None | Some("") => Ok(Self::All),
            Some("level=found") => Ok(Self::Found),
            Some(query) => query
                .strip_prefix("level=")
                .and_then(safe_level)
                .map(Self::Level)
                .ok_or(BAD),
        }
    }

    fn echo(&self) -> Option<String> {
        match self {
            Self::All => None,
            Self::Found => Some("found".into()),
            Self::Level(n) => Some(n.to_string()),
        }
    }
}

fn positive_decimal(value: &str) -> bool {
    matches!(value.as_bytes().first(), Some(b'1'..=b'9'))
        && value.bytes().all(|c| c.is_ascii_digit())
}

fn safe_level(value: &str) -> Option<u64> {
    if !positive_decimal(value) {
        return None;
    }
    value
        .parse::<u64>()
        .ok()
        .filter(|n| *n <= 9_007_199_254_740_991)
}

fn valid_cell(value: &str) -> bool {
    let parts: Vec<_> = value.split('-').collect();
    parts.len() == 3 && parts.iter().all(|p| positive_decimal(p))
}

fn discovery_cell(report: &Report) -> Option<&str> {
    report
        .title
        .strip_prefix("Обнаружено владение монстров · ")
        .filter(|cell| valid_cell(cell))
}

// Keep in sync with frontend researchReportTitle.ts. Only use the saved
// discovery detail, never a current monster/map lookup.
fn discovery_level(report: &Report, cell: &str) -> Option<u64> {
    let text = report.text.replace("\r\n", "\n");
    let lines: Vec<_> = text.split('\n').collect();
    if !matches!(lines.len(), 3 | 4)
        || lines[0].strip_prefix("Ячейка: ") != Some(cell)
        || !lines[1].strip_prefix("Откуда: ").is_some_and(valid_cell)
        || (lines.len() == 4
            && !matches!(
                lines[2],
                "Местность: Лес"
                    | "Местность: Пустыня"
                    | "Местность: Горы"
                    | "Местность: Мёртвые земли"
            ))
    {
        return None;
    }
    let details = lines[lines.len() - 1];
    if [
        "Местность: ",
        "Ячейка: ",
        "Откуда: ",
        "Исследование не завершено.",
        "Владений монстров не обнаружено.",
    ]
    .iter()
    .any(|prefix| details.starts_with(prefix))
    {
        return None;
    }
    let (name, level) = details.rsplit_once(" · уровень ")?;
    if name.chars().next().is_none_or(|c| {
        matches!(c,
        '\t'..='\r' | ' ' | '\u{a0}' | '\u{1680}' | '\u{2000}'..='\u{200a}'
        | '\u{2028}' | '\u{2029}' | '\u{202f}' | '\u{205f}' | '\u{3000}' | '\u{feff}')
    }) || name.contains(" · уровень ")
        || name.contains(['\r', '\u{2028}', '\u{2029}'])
    {
        return None;
    }
    safe_level(level)
}

const PAGE: usize = 200;

#[derive(Default, Deserialize, Serialize)]
#[serde(deny_unknown_fields)]
struct Mailbox {
    reports: Vec<Report>,
    // Retain only the ID, never the text, of removed reports. A delayed outbox
    // retry must acknowledge delivery without making a deleted report visible.
    deleted: BTreeSet<String>,
}

#[derive(Deserialize)]
#[serde(untagged, deny_unknown_fields)]
enum DeleteSpec {
    Selected { ids: Vec<String> },
    All { all: bool },
}

#[derive(Serialize, Deserialize)]
struct DeleteResult {
    deleted: usize,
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

    async fn read(&self, mailbox: &str) -> Result<Mailbox, Error> {
        let path = self.root.join(format!("{mailbox}.json"));
        match fs::read(path).await {
            // Original mailboxes were bare arrays. Until their first deletion
            // keep writing that format; thereafter the atomic file includes IDs.
            Ok(raw) if raw.iter().find(|c| !c.is_ascii_whitespace()) == Some(&b'[') => {
                let reports = serde_json::from_slice(&raw).map_err(|_| STORAGE)?;
                Ok(Mailbox {
                    reports,
                    ..Default::default()
                })
            }
            Ok(raw) => serde_json::from_slice(&raw).map_err(|_| STORAGE),
            Err(e) if e.kind() == io::ErrorKind::NotFound => Ok(Mailbox::default()),
            Err(_) => Err(STORAGE),
        }
    }

    #[cfg(test)]
    async fn list(&self, mailbox: &str) -> Result<Reports, Error> {
        self.list_battle(mailbox, None).await
    }

    async fn list_battle(
        &self,
        mailbox: &str,
        filter: Option<BattleType>,
    ) -> Result<Reports, Error> {
        if !valid_id(mailbox) {
            return Err(BAD);
        }
        let _guard = self.lock.lock().await;
        let reports = self
            .read(mailbox)
            .await?
            .reports
            .into_iter()
            .filter(|report| filter.is_none_or(|kind| battle_type(report) == Some(kind)))
            .take(PAGE)
            .collect(); // Limit after filtering, not the persisted history.
        Ok(Reports { reports, filter })
    }

    async fn list_research(
        &self,
        mailbox: &str,
        filter: ResearchFilter,
    ) -> Result<ResearchReports, Error> {
        if !valid_id(mailbox) {
            return Err(BAD);
        }
        let _guard = self.lock.lock().await;
        let mut reports = Vec::new();
        let mut levels = BTreeSet::new();
        for report in self.read(mailbox).await?.reports {
            let cell = discovery_cell(&report);
            let level = cell.and_then(|cell| discovery_level(&report, cell));
            if let Some(n) = level {
                levels.insert(n);
            }
            let selected = match filter {
                ResearchFilter::All => true,
                ResearchFilter::Found => cell.is_some(),
                ResearchFilter::Level(n) => level == Some(n),
            };
            if selected && reports.len() < PAGE {
                reports.push(report);
            }
        }
        Ok(ResearchReports {
            reports,
            levels,
            filter: filter.echo(),
        })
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
        let mut state = self.read(mailbox).await?;
        if state.deleted.contains(&report.id) {
            return Ok(StatusCode::NO_CONTENT);
        }
        let reports = &mut state.reports;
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
        self.write(mailbox, &state).await?;
        Ok(StatusCode::CREATED)
    }

    async fn delete_reports(&self, mailbox: &str, spec: DeleteSpec) -> Result<DeleteResult, Error> {
        if !valid_id(mailbox) {
            return Err(BAD);
        }
        let selected = match spec {
            DeleteSpec::All { all: true } => None,
            DeleteSpec::Selected { ids }
                if !ids.is_empty() && ids.len() <= PAGE && ids.iter().all(|id| valid_id(id)) =>
            {
                Some(ids.into_iter().collect::<BTreeSet<_>>())
            }
            _ => return Err(BAD),
        };
        let _guard = self.lock.lock().await;
        let mut state = self.read(mailbox).await?;
        let before = state.reports.len();
        state.reports.retain(|report| {
            if selected.as_ref().is_none_or(|ids| ids.contains(&report.id)) {
                state.deleted.insert(report.id.clone());
                false
            } else {
                true
            }
        });
        let deleted = before - state.reports.len();
        if deleted != 0 {
            self.write(mailbox, &state).await?;
        }
        state.reports.truncate(PAGE);
        Ok(DeleteResult {
            deleted,
            reports: state.reports,
        })
    }

    // Callers hold the mailbox storage lock for the entire read/modify/write.
    async fn write(&self, mailbox: &str, state: &Mailbox) -> Result<(), Error> {
        let tmp = self.root.join(format!("{mailbox}.tmp"));
        let target = self.root.join(format!("{mailbox}.json"));
        let data = if state.deleted.is_empty() {
            serde_json::to_vec(&state.reports)
        } else {
            serde_json::to_vec(state)
        }
        .map_err(|_| STORAGE)?;
        fs::create_dir_all(&self.root).await.map_err(|_| STORAGE)?;
        fs::write(&tmp, data).await.map_err(|_| STORAGE)?;
        fs::rename(tmp, target).await.map_err(|_| STORAGE)
    }
}

async fn list(
    State(app): State<App>,
    Path(mailbox): Path<String>,
    headers: HeaderMap,
    RawQuery(query): RawQuery,
) -> Result<Json<Reports>, Error> {
    app.authorize(&headers).await?;
    let filter = BattleType::parse(query.as_deref())?;
    app.list_battle(&mailbox, filter).await.map(Json)
}
async fn list_research(
    State(app): State<App>,
    Path(mailbox): Path<String>,
    headers: HeaderMap,
    RawQuery(query): RawQuery,
) -> Result<Json<ResearchReports>, Error> {
    app.authorize(&headers).await?;
    let filter = ResearchFilter::parse(query.as_deref())?;
    app.list_research(&mailbox, filter).await.map(Json)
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
async fn delete_reports(
    State(app): State<App>,
    Path(mailbox): Path<String>,
    headers: HeaderMap,
    body: Result<Json<DeleteSpec>, axum::extract::rejection::JsonRejection>,
) -> Result<Json<DeleteResult>, Error> {
    app.authorize(&headers).await?;
    let Json(spec) = body.map_err(|_| BAD)?;
    app.delete_reports(&mailbox, spec).await.map(Json)
}

fn router(app: App) -> Router {
    let research = App {
        root: app.root.join("research"),
        ..app.clone()
    };
    let research_routes = Router::new()
        .route(
            "/mailboxes/{mailbox}/research-reports",
            get(list_research).post(publish),
        )
        .route(
            "/mailboxes/{mailbox}/research-reports/delete",
            post(delete_reports),
        )
        .with_state(research);
    Router::new()
        .merge(research_routes)
        .route("/health", get(|| async { "ok" }))
        .route(
            "/mailboxes/{mailbox}/battle-reports",
            get(list).post(publish),
        )
        .route(
            "/mailboxes/{mailbox}/battle-reports/delete",
            post(delete_reports),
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
