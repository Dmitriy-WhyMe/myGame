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
    static SEQ: std::sync::atomic::AtomicUsize = std::sync::atomic::AtomicUsize::new(0);
    let dir = env::temp_dir().join(format!(
        "mygame-inbox-{}-{}-{}",
        std::process::id(),
        SEQ.fetch_add(1, std::sync::atomic::Ordering::Relaxed),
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

// All operations in the following tests use a unique temporary mailbox directory.
async fn remove_http(
    app: &App,
    mailbox: &str,
    category: &str,
    body: serde_json::Value,
    key: &str,
) -> axum::response::Response {
    router(app.clone())
        .oneshot(
            Request::builder()
                .method("POST")
                .uri(format!("/mailboxes/{mailbox}/{category}-reports/delete"))
                .header("x-inbox-key", key)
                .header("Content-Type", "application/json")
                .body(Body::from(body.to_string()))
                .unwrap(),
        )
        .await
        .unwrap()
}

#[tokio::test]
async fn bulk_delete_and_selected_are_scoped_durable_and_atomic() {
    let state = fixture().await;
    let research = App {
        root: state.root.join("research"),
        ..state.clone()
    };
    fs::create_dir(&research.root).await.unwrap();
    let reports: Vec<_> = (1..=203)
        .rev()
        .map(|n| {
            let id = format!("10000000-0000-4000-8000-{n:012x}");
            report(&id, n)
        })
        .collect();
    // Original installations store sorted bare arrays; never truncate their history on disk.
    let path = research.root.join(format!("{A}.json"));
    fs::write(&path, serde_json::to_vec(&reports).unwrap())
        .await
        .unwrap();
    state.save(A, reports[0].clone()).await.unwrap(); // Same id, different category.
    research.save(B, reports[0].clone()).await.unwrap(); // Same id, different owner.
    let selected = serde_json::json!({"ids":[reports[0].id,reports[0].id,reports[1].id]});
    let rsp = remove_http(&state, A, "research", selected.clone(), KEY).await;
    assert_eq!(rsp.status(), StatusCode::OK);
    let list: DeleteResult =
        serde_json::from_slice(&to_bytes(rsp.into_body(), 65536).await.unwrap()).unwrap();
    assert_eq!(list.deleted, 2);
    assert_eq!(list.reports, reports[2..202]);
    assert_eq!(
        remove_http(&state, A, "research", selected, KEY)
            .await
            .status(),
        StatusCode::OK
    );
    let revived = App {
        lock: Default::default(),
        ..research.clone()
    };
    assert_eq!(
        revived.save(A, reports[0].clone()).await.unwrap(),
        StatusCode::NO_CONTENT
    );
    assert_eq!(revived.list(A).await.unwrap().reports, reports[2..202]);
    let rsp = remove_http(&state, A, "research", serde_json::json!({"all":true}), KEY).await;
    assert_eq!(rsp.status(), StatusCode::OK);
    let out: DeleteResult =
        serde_json::from_slice(&to_bytes(rsp.into_body(), 65536).await.unwrap()).unwrap();
    assert_eq!(out.deleted, 201); // Includes the item beyond the response limit.
    assert!(out.reports.is_empty());
    assert_eq!(
        research.save(A, reports[202].clone()).await.unwrap(),
        StatusCode::NO_CONTENT
    );
    assert_eq!(
        research.save(A, report(B, 900)).await.unwrap(),
        StatusCode::CREATED
    );
    assert_eq!(
        research.list(A).await.unwrap().reports,
        vec![report(B, 900)]
    );
    assert_eq!(
        state.list(A).await.unwrap().reports,
        vec![reports[0].clone()]
    );
    assert_eq!(
        research.list(B).await.unwrap().reports,
        vec![reports[0].clone()]
    );
    let disk: Mailbox = serde_json::from_slice(&fs::read(path).await.unwrap()).unwrap();
    assert_eq!(disk.deleted.len(), 203);
    assert_eq!(disk.reports, vec![report(B, 900)]);
    cleanup(research).await;
    cleanup(state).await;
}

#[tokio::test]
async fn invalid_delete_does_not_change_storage() {
    let state = fixture().await;
    state.save(A, report(A, 1)).await.unwrap();
    let path = state.root.join(format!("{A}.json"));
    let initial = fs::read(&path).await.unwrap();
    for invalid in [
        serde_json::json!({}),
        serde_json::json!({"all":false}),
        serde_json::json!({"ids":[]}),
        serde_json::json!({"ids":[A],"all":true}),
        serde_json::json!({"all":true,"extra":null}),
        serde_json::json!({"ids":[A],"inboxId":B}),
        serde_json::json!({"ids":["not-a-uuid"]}),
        serde_json::json!({"ids":vec![A;201]}),
        serde_json::json!({"all":1}),
    ] {
        assert_eq!(
            remove_http(&state, A, "battle", invalid, KEY)
                .await
                .status(),
            StatusCode::BAD_REQUEST
        );
    }
    assert_eq!(
        remove_http(&state, A, "battle", serde_json::json!({"all":true}), "bad")
            .await
            .status(),
        StatusCode::UNAUTHORIZED
    );
    assert_eq!(
        remove_http(
            &state,
            "bogus",
            "battle",
            serde_json::json!({"all":true}),
            KEY
        )
        .await
        .status(),
        StatusCode::BAD_REQUEST
    );
    assert_eq!(fs::read(&path).await.unwrap(), initial);
    fs::write(&path, b"{\"reports\":[],\"unexpected\":1}")
        .await
        .unwrap();
    assert_eq!(
        remove_http(&state, A, "battle", serde_json::json!({"all":true}), KEY)
            .await
            .status(),
        StatusCode::INTERNAL_SERVER_ERROR
    );
    assert_eq!(
        fs::read(&path).await.unwrap(),
        b"{\"reports\":[],\"unexpected\":1}"
    );
    cleanup(state).await;
}

#[tokio::test]
async fn concurrent_retry_new_arrival_and_selected_delete_remain_consistent() {
    let state = fixture().await;
    state.save(A, report(A, 1)).await.unwrap();
    let (deleted, new, retry) = tokio::join!(
        state.delete_reports(
            A,
            DeleteSpec::Selected {
                ids: vec![A.into()]
            }
        ),
        state.save(A, report(B, 2)),
        state.save(A, report(A, 1))
    );
    assert_eq!(deleted.unwrap().deleted, 1);
    assert_eq!(new.unwrap(), StatusCode::CREATED);
    assert_eq!(retry.unwrap(), StatusCode::NO_CONTENT);
    assert_eq!(state.list(A).await.unwrap().reports, vec![report(B, 2)]);
    cleanup(state).await;
}

fn discovery(id: &str, time: u64, detail: &str) -> Report {
    Report {
        id: id.into(),
        created_at: time,
        title: "Обнаружено владение монстров · 34-12-9".into(),
        text: format!("Ячейка: 34-12-9\nОткуда: 34-12-51\nМестность: Горы\n{detail}"),
    }
}

async fn get_research(
    app: &App,
    mailbox: &str,
    query: &str,
    key: &str,
) -> axum::response::Response {
    router(app.clone())
        .oneshot(
            Request::builder()
                .uri(format!("/mailboxes/{mailbox}/research-reports{query}"))
                .header("x-inbox-key", key)
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap()
}

async fn research_page(app: &App, mailbox: &str, query: &str) -> ResearchReports {
    let response = get_research(app, mailbox, query, KEY).await;
    assert_eq!(response.status(), StatusCode::OK);
    serde_json::from_slice(&to_bytes(response.into_body(), 262144).await.unwrap()).unwrap()
}

#[tokio::test]
async fn research_filters_before_page_and_metadata_tracks_full_history() {
    let state = fixture().await;
    let research = App {
        root: state.root.join("research"),
        ..state.clone()
    };
    fs::create_dir(&research.root).await.unwrap();
    let old = discovery(A, 1, "Логово · уровень 3");
    let other = discovery(B, 2, "Логово · уровень 1");
    let unknown = discovery("20000000-0000-4000-8000-000000000001", 3, "Логово");
    let wrong = discovery(
        "20000000-0000-4000-8000-000000000002",
        4,
        "Логово · уровень 9007199254740992",
    );
    let mut reports: Vec<_> = (5..=207)
        .rev()
        .map(|n| report(&format!("10000000-0000-4000-8000-{n:012x}"), n))
        .collect();
    reports.extend([wrong.clone(), unknown.clone(), other.clone(), old.clone()]);
    fs::write(
        research.root.join(format!("{A}.json")),
        serde_json::to_vec(&reports).unwrap(),
    )
    .await
    .unwrap();
    research
        .save(B, discovery(B, 1, "Логово · уровень 7"))
        .await
        .unwrap();
    state
        .save(A, discovery(B, 1, "Логово · уровень 6"))
        .await
        .unwrap();
    let all = research_page(&state, A, "").await;
    assert_eq!(all.reports, reports[..200]);
    assert_eq!(all.levels, BTreeSet::from([1, 3]));
    assert_eq!(all.filter, None);
    let found = research_page(&state, A, "?level=found").await;
    assert_eq!(
        found.reports,
        vec![wrong, unknown, other.clone(), old.clone()]
    );
    assert_eq!(found.levels, all.levels);
    assert_eq!(found.filter.as_deref(), Some("found"));
    let three = research_page(&state, A, "?level=3").await;
    assert_eq!(three.reports, vec![old.clone()]);
    assert_eq!(three.levels, all.levels);
    assert_eq!(three.filter.as_deref(), Some("3"));
    assert_eq!(
        research_page(&state, B, "?level=found").await.levels,
        BTreeSet::from([7])
    );
    assert!(
        research_page(&state, A, "?level=6")
            .await
            .reports
            .is_empty()
    );
    for query in [
        "?level=0",
        "?level=-1",
        "?level=01",
        "?level=1.5",
        "?level=9007199254740992",
        "?level=3&level=1",
        "?level=3&extra=x",
        "?level=",
        "?level=all",
        "?extra=1",
    ] {
        assert_eq!(
            get_research(&state, A, query, KEY).await.status(),
            StatusCode::BAD_REQUEST,
            "{query}"
        );
    }
    assert_eq!(
        get_research(&state, A, "?level=3", "bad").await.status(),
        StatusCode::UNAUTHORIZED
    );
    assert_eq!(
        remove_http(&state, A, "research", serde_json::json!({"ids":[A]}), KEY)
            .await
            .status(),
        StatusCode::OK
    );
    assert!(
        research_page(&state, A, "?level=3")
            .await
            .reports
            .is_empty()
    );
    assert_eq!(
        research_page(&state, A, "").await.levels,
        BTreeSet::from([1])
    );
    assert_eq!(research.save(A, old).await.unwrap(), StatusCode::NO_CONTENT);
    let new = discovery(
        "20000000-0000-4000-8000-000000000003",
        208,
        "Логово · уровень 4",
    );
    research.save(A, new.clone()).await.unwrap();
    let found = research_page(&state, A, "?level=4").await;
    assert_eq!(found.reports, vec![new]);
    assert_eq!(found.levels, BTreeSet::from([1, 4]));
    cleanup(research).await;
    cleanup(state).await;
}

#[test]
fn research_level_matches_canonical_discovery_snapshot() {
    let base = discovery(A, 1, "Логово · уровень 3");
    assert_eq!(
        discovery_level(&base, discovery_cell(&base).unwrap()),
        Some(3)
    );
    let mut legacy = base.clone();
    legacy.text = legacy
        .text
        .replace("Местность: Горы\n", "")
        .replace('\n', "\r\n");
    assert_eq!(discovery_level(&legacy, "34-12-9"), Some(3));
    for text in [
        base.text.replace("Ячейка: 34-12-9", "Ячейка: 34-12-8"),
        base.text.replace("Откуда: 34-12-51", "Откуда: invalid"),
        base.text.replace("Местность: Горы", "Местность: Неверно"),
        base.text.replace("Логово", "Местность: Горы"),
        base.text.replace("Логово", "Логово · уровень 8"),
        base.text.replace("уровень 3", "уровень 03"),
        format!("{}\n", base.text),
    ] {
        let r = Report {
            text,
            ..base.clone()
        };
        assert_eq!(discovery_level(&r, "34-12-9"), None, "{:?}", r.text);
    }
    let mut malformed = base;
    malformed.title.push(' ');
    assert_eq!(discovery_cell(&malformed), None);
}

fn battle_report(id: &str, time: u64, outcome: &str, target: &str, marker: Option<&str>) -> Report {
    let details = if outcome == "Бой не состоялся" {
        "Не удалось провести бой"
    } else {
        "Раундов: 1\nАтакующие: нет войск\nЗащитники: нет войск\nДобыча: нет"
    };
    Report {
        id: id.into(),
        created_at: time,
        title: format!("{outcome}: {target}"),
        text: format!(
            "{}Откуда: Город (34-12-51)\nЦель: {target} (34-12-9)\n{details}",
            marker.map(|m| format!("{m}\n")).unwrap_or_default()
        ),
    }
}

#[test]
fn battle_type_uses_authoritative_marker_and_canonical_legacy_fields() {
    for (outcome, target, marker, expected) in [
        ("Победа", "Логово [3]", None, BattleType::Monster),
        ("Поражение", "Логово [1]", None, BattleType::Monster),
        ("Бой не состоялся", "Логово [2]", None, BattleType::Monster),
        ("Ничья", "Castle", None, BattleType::Player),
        ("Бой не состоялся", "Castle", None, BattleType::Player),
        (
            "Победа",
            "Логово [3]",
            Some("Тип боя: Игроки"),
            BattleType::Player,
        ),
        (
            "Победа",
            "Castle",
            Some("Тип боя: Монстры"),
            BattleType::Monster,
        ),
    ] {
        let report = battle_report(A, 1, outcome, target, marker);
        assert_eq!(battle_type(&report), Some(expected), "{report:?}");
    }
    let mut report = battle_report(A, 1, "Победа", "Castle", None);
    report.text.push_str("\nТип боя: Монстры");
    assert_eq!(battle_type(&report), Some(BattleType::Player));
    for text in [
        report.text.replace("Цель: Castle", "Цель: Other"),
        report.text.replace("(34-12-9)", "(invalid)"),
        report.text.replace("Раундов: 1", "Раундов: ошибка"),
        format!("Тип боя: unknown\n{}", report.text),
        "Цель: Castle (34-12-9)".into(),
    ] {
        let malformed = Report {
            text,
            ..report.clone()
        };
        assert_eq!(battle_type(&malformed), None, "{malformed:?}");
    }
    report.title = "Отчёт: Castle".into();
    assert_eq!(battle_type(&report), None);
}

async fn get_battle(app: &App, mailbox: &str, query: &str, key: &str) -> axum::response::Response {
    router(app.clone())
        .oneshot(
            Request::builder()
                .uri(format!("/mailboxes/{mailbox}/battle-reports{query}"))
                .header("x-inbox-key", key)
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap()
}

async fn battle_page(app: &App, mailbox: &str, query: &str) -> Reports {
    let response = get_battle(app, mailbox, query, KEY).await;
    assert_eq!(response.status(), StatusCode::OK);
    serde_json::from_slice(&to_bytes(response.into_body(), 262144).await.unwrap()).unwrap()
}

#[tokio::test]
async fn battle_filter_precedes_limit_and_preserves_storage_and_categories() {
    let state = fixture().await;
    let research = App {
        root: state.root.join("research"),
        ..state.clone()
    };
    fs::create_dir(&research.root).await.unwrap();
    let old = battle_report(A, 1, "Победа", "Логово [2]", None);
    let old_marker = battle_report(B, 2, "Бой не состоялся", "Castle", Some("Тип боя: Монстры"));
    let malformed = report("20000000-0000-4000-8000-000000000001", 3);
    let mut reports: Vec<_> = (4..=206)
        .rev()
        .map(|n| {
            battle_report(
                &format!("10000000-0000-4000-8000-{n:012x}"),
                n,
                "Победа",
                "Логово [2]",
                Some("Тип боя: Игроки"),
            )
        })
        .collect();
    reports.extend([malformed.clone(), old_marker.clone(), old.clone()]);
    let path = state.root.join(format!("{A}.json"));
    let initial = serde_json::to_vec(&reports).unwrap();
    fs::write(&path, &initial).await.unwrap();
    state.save(B, old.clone()).await.unwrap();
    research
        .save(A, discovery(A, 1, "Логово · уровень 3"))
        .await
        .unwrap();
    let all = battle_page(&state, A, "").await;
    assert_eq!(all.reports, reports[..200]);
    assert_eq!(all.filter, None);
    let json = serde_json::to_value(all).unwrap();
    assert_eq!(json.as_object().unwrap().len(), 1);
    let monsters = battle_page(&state, A, "?type=monster").await;
    assert_eq!(monsters.reports, vec![old_marker.clone(), old.clone()]);
    assert_eq!(monsters.filter, Some(BattleType::Monster));
    let players = battle_page(&state, A, "?type=player").await;
    assert_eq!(players.reports, reports[..200]);
    assert_eq!(players.filter, Some(BattleType::Player));
    assert_eq!(
        battle_page(&state, B, "?type=monster").await.reports,
        vec![old.clone()]
    );
    assert_eq!(research_page(&state, A, "?level=3").await.reports.len(), 1);
    assert_eq!(
        get_research(&state, A, "?type=monster", KEY).await.status(),
        StatusCode::BAD_REQUEST
    );
    for query in [
        "?type=all",
        "?type=",
        "?type=Monster",
        "?type=monster&type=player",
        "?type=monster&level=1",
        "?level=found",
        "?type=player&extra=1",
    ] {
        assert_eq!(
            get_battle(&state, A, query, KEY).await.status(),
            StatusCode::BAD_REQUEST,
            "{query}"
        );
    }
    assert_eq!(
        get_battle(&state, A, "?type=monster", "bad").await.status(),
        StatusCode::UNAUTHORIZED
    );
    assert_eq!(initial, fs::read(&path).await.unwrap());
    assert_eq!(
        remove_http(&state, A, "battle", serde_json::json!({"ids":[A]}), KEY)
            .await
            .status(),
        StatusCode::OK
    );
    assert_eq!(
        state.save(A, old.clone()).await.unwrap(),
        StatusCode::NO_CONTENT
    );
    assert_eq!(
        battle_page(&state, A, "?type=monster").await.reports,
        vec![old_marker]
    );
    assert_eq!(
        state
            .save(
                A,
                battle_report(
                    "20000000-0000-4000-8000-000000000002",
                    207,
                    "Победа",
                    "Castle",
                    Some("Тип боя: Монстры")
                )
            )
            .await
            .unwrap(),
        StatusCode::CREATED
    );
    assert_eq!(
        battle_page(&state, A, "?type=monster").await.reports.len(),
        2
    );
    assert_eq!(
        remove_http(&state, A, "battle", serde_json::json!({"all":true}), KEY)
            .await
            .status(),
        StatusCode::OK
    );
    assert!(
        battle_page(&state, A, "?type=monster")
            .await
            .reports
            .is_empty()
    );
    assert_eq!(
        battle_page(&state, B, "?type=monster").await.reports,
        vec![old]
    );
    assert_eq!(research_page(&state, A, "?level=3").await.reports.len(), 1);
    cleanup(research).await;
    cleanup(state).await;
}
