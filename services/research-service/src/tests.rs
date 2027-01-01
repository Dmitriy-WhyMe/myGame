use super::*;
use axum::{
    body::{Body, to_bytes},
    http::{Method, Request},
};
use std::sync::atomic::{AtomicU64, Ordering};
use tower::ServiceExt;
static SERIAL: AtomicU64 = AtomicU64::new(0);
const KEY: &str = "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef";
struct Temp(PathBuf);
impl Temp {
    fn new() -> Self {
        let p = env::temp_dir().join(format!(
            "mygame-research-test-{}-{}-{}",
            std::process::id(),
            now_ms(),
            SERIAL.fetch_add(1, Ordering::Relaxed)
        ));
        fs::create_dir(&p).unwrap();
        Self(p)
    }
}
impl Drop for Temp {
    fn drop(&mut self) {
        assert!(
            self.0.parent() == Some(env::temp_dir().as_path())
                && self
                    .0
                    .file_name()
                    .unwrap()
                    .to_string_lossy()
                    .starts_with("mygame-research-test-")
        );
        let _ = fs::remove_dir_all(&self.0);
    }
}
fn ack_req(token: &str, due_at: Option<u64>) -> Ack {
    Ack {
        token: token.into(),
        due_at,
    }
}
#[test]
fn priority_and_leases() {
    let mut q = Queue::default();
    q.upsert(2, Some(12)).unwrap();
    q.upsert(3, Some(10)).unwrap();
    q.upsert(1, Some(10)).unwrap();
    assert!(q.claim(2, 9).unwrap().jobs.is_empty());
    let a = q.claim(2, 10).unwrap();
    assert_eq!(
        a.jobs.iter().map(|j| j.profile_id).collect::<Vec<_>>(),
        vec![1, 3]
    );
    assert_eq!(a.next_due_at, Some(12));
    assert!(q.claim(2, 11).unwrap().jobs.is_empty());
    assert_eq!(q.ack(1, ack_req(&a.jobs[0].token, Some(20)), 11), Ok(()));
    let b = q.claim(2, 12).unwrap();
    assert_eq!(b.jobs[0].profile_id, 2);
    assert_eq!(q.ack(2, ack_req(&b.jobs[0].token, None), 12), Ok(()));
    assert_eq!(q.claim(2, 20).unwrap().jobs[0].profile_id, 1);
    let expired = q.claim(2, 10 + LEASE_MS).unwrap();
    assert_eq!(expired.jobs[0].profile_id, 3);
    assert_ne!(expired.jobs[0].token, a.jobs[1].token);
    assert_eq!(
        q.ack(3, ack_req(&a.jobs[1].token, None), 10 + LEASE_MS),
        Err(STALE)
    );
}
#[test]
fn upsert_reconcile_races_and_restart() {
    let temp = Temp::new();
    let path = temp.0.join("jobs.json");
    let mut q = Queue::default();
    q.upsert(123, Some(30)).unwrap();
    let lease = q.claim(1, 30).unwrap().jobs.pop().unwrap();
    save(&path, &q.snapshot).unwrap();
    let mut q = Queue::load(&path).unwrap();
    assert!(q.claim(1, 31).unwrap().jobs.is_empty()); // Lease survived process restart.
    let later = q.claim(1, 30 + LEASE_MS).unwrap().jobs.pop().unwrap();
    assert_ne!(lease.token, later.token);
    q.upsert(123, Some(50_000)).unwrap();
    assert_eq!(q.ack(123, ack_req(&later.token, None), 31), Err(STALE));
    let next = q.claim(1, 50_000).unwrap().jobs.pop().unwrap();
    q.reconcile(vec![Scheduled {
        profile_id: 123,
        due_at: 60_000,
    }])
    .unwrap();
    assert_eq!(q.ack(123, ack_req(&next.token, None), 50_000), Err(STALE));
    save(&path, &q.snapshot).unwrap();
    let mut q = Queue::load(&path).unwrap();
    assert!(q.claim(1, 59_999).unwrap().jobs.is_empty());
    let fresh = q.claim(1, 60_000).unwrap().jobs.pop().unwrap();
    assert_ne!(fresh.token, next.token);
    assert_eq!(q.ack(123, ack_req(&fresh.token, None), 60_000), Ok(()));
    save(&path, &q.snapshot).unwrap();
    assert!(Queue::load(&path).unwrap().snapshot.jobs.is_empty());
    fs::write(&path, "{").unwrap();
    assert!(Queue::load(&path).is_err());
}
async fn req(
    app: &Router,
    method: Method,
    route: &str,
    body: &str,
    key: Option<&str>,
) -> (StatusCode, Vec<u8>) {
    let mut request = Request::builder()
        .method(method)
        .uri(route)
        .header("content-type", "application/json");
    if let Some(key) = key {
        request = request.header("x-research-key", key);
    }
    let res = app
        .clone()
        .oneshot(request.body(Body::from(body.to_owned())).unwrap())
        .await
        .unwrap();
    let status = res.status();
    let bytes = to_bytes(res.into_body(), 1024 * 1024)
        .await
        .unwrap()
        .to_vec();
    (status, bytes)
}
#[tokio::test]
async fn api_auth_validation_and_300_profile_batch() {
    let dir = Temp::new();
    let state = dir.0.join("jobs.json");
    let keyfile = dir.0.join("key");
    let app = router(App::load(state.clone(), keyfile.clone(), None).unwrap());
    assert_eq!(
        req(&app, Method::GET, "/health", "", None).await.0,
        StatusCode::OK
    );
    let claim = r#"{"limit":1}"#;
    assert_eq!(
        req(&app, Method::POST, "/claim", claim, Some(KEY)).await.0,
        StatusCode::UNAUTHORIZED
    );
    fs::write(keyfile, KEY).unwrap();
    assert_eq!(
        req(&app, Method::POST, "/claim", claim, None).await.0,
        StatusCode::UNAUTHORIZED
    );
    assert_eq!(
        req(&app, Method::POST, "/claim", r#"{"limit":129}"#, Some(KEY))
            .await
            .0,
        StatusCode::BAD_REQUEST
    );
    assert_eq!(
        req(&app, Method::PUT, "/jobs/0", r#"{"dueAt":1}"#, Some(KEY))
            .await
            .0,
        StatusCode::BAD_REQUEST
    );
    assert_eq!(
        req(
            &app,
            Method::PUT,
            "/jobs/1",
            r#"{"dueAt":9007199254740992}"#,
            Some(KEY)
        )
        .await
        .0,
        StatusCode::BAD_REQUEST
    );
    assert_eq!(
        req(&app, Method::PUT, "/jobs/1", r#"{}"#, Some(KEY))
            .await
            .0,
        StatusCode::UNPROCESSABLE_ENTITY
    );
    let body=serde_json::json!({"jobs":(1..=300).map(|id|serde_json::json!({"profileId":id,"dueAt":300-id})).collect::<Vec<_>>()}).to_string();
    assert_eq!(
        req(&app, Method::POST, "/reconcile", &body, Some(KEY))
            .await
            .0,
        StatusCode::OK
    );
    let start = std::time::Instant::now();
    let mut ids = Vec::new();
    for _ in 0..10 {
        let response = req(&app, Method::POST, "/claim", r#"{"limit":32}"#, Some(KEY)).await;
        assert_eq!(response.0, StatusCode::OK);
        let batch: Claims = serde_json::from_slice(&response.1).unwrap();
        for j in batch.jobs {
            ids.push(j.profile_id);
            let ack = serde_json::json!({"token":j.token,"dueAt":null}).to_string();
            assert_eq!(
                req(
                    &app,
                    Method::POST,
                    &format!("/jobs/{}/ack", j.profile_id),
                    &ack,
                    Some(KEY)
                )
                .await
                .0,
                StatusCode::OK
            );
        }
    }
    assert_eq!(ids, (1..=300).rev().collect::<Vec<_>>());
    assert!(Queue::load(&state).unwrap().snapshot.jobs.is_empty());
    eprintln!(
        "300 profile jobs, durable claim and ack: {:?}",
        start.elapsed()
    );
}
