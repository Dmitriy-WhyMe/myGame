use super::*;
use axum::{
    body::{Body, to_bytes},
    http::Request,
};
use std::time::{SystemTime, UNIX_EPOCH};
use tower::ServiceExt;

const A: &str = "00000000-0000-4000-8000-000000000001";
const B: &str = "00000000-0000-4000-8000-000000000002";
const KEY: &str = "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef";

async fn fixture() -> App {
    let dir = env::temp_dir().join(format!(
        "mygame-inbox-{}-{}",
        std::process::id(),
        SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .unwrap()
            .as_nanos()
    ));
    fs::create_dir(&dir).await.unwrap();
    let key_file = dir.join("gateway.key");
    fs::write(&key_file, KEY).await.unwrap();
    App {
        root: dir,
        key_file,
        lock: Default::default(),
    }
}
async fn cleanup(app: App) {
    for name in [
        format!("{A}.json"),
        format!("{B}.json"),
        "gateway.key".into(),
    ] {
        match fs::remove_file(app.root.join(name)).await {
            Err(e) if e.kind() == io::ErrorKind::NotFound => {}
            other => other.unwrap(),
        }
    }
    fs::remove_dir(&app.root).await.unwrap();
}
fn report(id: &str, time: u64) -> Report {
    Report {
        id: id.into(),
        title: "Бой".into(),
        text: "Ничья".into(),
        created_at: time,
    }
}
#[tokio::test]
async fn request_contract_persistence_and_isolation() {
    let state = fixture().await;
    let app = router(state.clone());
    let path = format!("/mailboxes/{A}/battle-reports");
    let get = |path: String, key: &str| {
        Request::builder()
            .uri(path)
            .header("x-inbox-key", key)
            .body(Body::empty())
            .unwrap()
    };
    let put = |report: Report| {
        Request::builder()
            .method("POST")
            .uri(&path)
            .header("x-inbox-key", KEY)
            .header("Content-Type", "application/json")
            .body(Body::from(serde_json::to_vec(&report).unwrap()))
            .unwrap()
    };
    assert_eq!(
        app.clone()
            .oneshot(get(path.clone(), "invalid"))
            .await
            .unwrap()
            .status(),
        StatusCode::UNAUTHORIZED
    );
    for (r, status) in [
        (report(A, 1), StatusCode::CREATED),
        (report(B, 2), StatusCode::CREATED),
        (report(A, 1), StatusCode::NO_CONTENT),
        (report(A, 5), StatusCode::CONFLICT),
        (report("not-an-id", 1), StatusCode::BAD_REQUEST),
    ] {
        assert_eq!(app.clone().oneshot(put(r)).await.unwrap().status(), status);
    }
    let fresh = router(App {
        lock: Default::default(),
        ..state.clone()
    });
    let rsp = fresh.oneshot(get(path, KEY)).await.unwrap();
    assert_eq!(rsp.status(), StatusCode::OK);
    let list: Reports =
        serde_json::from_slice(&to_bytes(rsp.into_body(), 8192).await.unwrap()).unwrap();
    assert_eq!(list.reports, vec![report(B, 2), report(A, 1)]);
    assert!(state.list(B).await.unwrap().reports.is_empty());
    assert_eq!(
        state.list("../foreign").await.err().unwrap().0,
        StatusCode::BAD_REQUEST
    );
    cleanup(state).await;
}
#[tokio::test]
async fn malformed_storage_is_not_replaced() {
    let state = fixture().await;
    let path = state.root.join(format!("{A}.json"));
    fs::write(&path, "broken").await.unwrap();
    assert_eq!(
        state.save(A, report(B, 1)).await.unwrap_err().0,
        StatusCode::INTERNAL_SERVER_ERROR
    );
    assert_eq!(fs::read_to_string(path).await.unwrap(), "broken");
    cleanup(state).await;
}
