//! A real call to Venice through the router for a person with no Venice account: the router makes them a key capped at
//! their limit (Router.Connect), uses it, and the key is deleted after. Spends real money (well under a cent); ignored by
//! default. Needs HUB_VENICE_KEY_FILE and HUB_VENICE_ADMIN_FILE (the owner's key files; never read here) and the rules
//! app on 127.0.0.1:8788. Run: cargo test --release --test venice_live -- --ignored --nocapture
use inference_router_host::serve::{serve_with, Setup};
use std::io::{Read, Write};
use std::net::TcpStream;

fn chat(at: std::net::SocketAddr, key: &str, yes: bool) -> (u16, String, String) {
    let body = r#"{"model":"mistral-small-3-2-24b-instruct","messages":[{"role":"user","content":"Reply with the word ready."}],"max_tokens":8,"provider":{"only":["venice"]}}"#;
    let mut s = TcpStream::connect(at).unwrap();
    write!(s, "POST /api/v1/chat/completions HTTP/1.1\r\nHost: x\r\nAuthorization: Bearer {key}\r\n{}Content-Type: application/json\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{body}",
           if yes { "X-Holohub-Yes: 1\r\n" } else { "" }, body.len()).unwrap();
    let mut all = String::new();
    s.read_to_string(&mut all).unwrap();
    let who = all.lines().find_map(|l| l.strip_prefix("X-Holohub-Provider: ")).unwrap_or("").to_string();
    let text = all.split("\r\n\r\n").nth(1).unwrap_or("").chars().take(300).collect();
    (all[9..12].parse().unwrap(), who, text)
}

#[test]
#[ignore]
fn a_person_without_a_venice_account_reaches_venice() {
    let dir = std::env::temp_dir().join(format!("hh-venice-{}", std::process::id()));
    std::fs::create_dir_all(&dir).unwrap();
    std::env::set_var("HUB_KEYS", dir.join("keys.json"));
    std::env::set_var("HUB_PROVIDER_KEYS", dir.join("provider-keys.json"));
    let at = serve_with(Setup { providers: vec![], added: vec![], table: false });
    // A person with a HoloHub key and a twenty-cent limit (Venice runs a call only with about $0.10 left on a key).
    let (key, _) = inference_router_host::keys::create(&serde_json::json!({"name": "venice test person", "limit": 0.2})).unwrap();
    let person = inference_router_host::keys::person(Some(&key)).unwrap();

    let (code, who, _) = chat(at, &key, false);
    println!("without a yes: {code} from {who}");
    assert_eq!(code, 428, "nothing is spent without the person's yes");

    let t = std::time::Instant::now();
    let (code, who, text) = chat(at, &key, true);
    println!("with a yes: {code} from {who} in {} ms: {text}", t.elapsed().as_millis());
    assert_eq!((code, who.as_str()), (200, "venice"));
    let made = std::fs::read_to_string(dir.join("provider-keys.json")).unwrap();
    let rows: serde_json::Value = serde_json::from_str(&made).unwrap();
    assert_eq!(rows.as_array().unwrap().len(), 1, "one key made for the person");
    assert_eq!(rows[0]["person"], person.as_str());

    let t = std::time::Instant::now();
    let (code, _, _) = chat(at, &key, true);
    println!("again, reusing the made key: {code} in {} ms", t.elapsed().as_millis());
    assert_eq!(code, 200);
    let left = inference_router_host::keys::cap(&person).unwrap();
    println!("limit left after two calls: {left} of 200000 millionths");
    assert!(left < 200_000 && left > 199_000, "the calls' reported cost is counted against the person's limit");

    assert_eq!(inference_router_host::connect::forget(&person), 1, "the made key is deleted at Venice");
    let _ = std::fs::remove_dir_all(&dir);
}

#[test]
#[ignore]
fn a_person_below_the_providers_floor_uses_the_shared_key() {
    let dir = std::env::temp_dir().join(format!("hh-venice-floor-{}", std::process::id()));
    std::fs::create_dir_all(&dir).unwrap();
    std::env::set_var("HUB_KEYS", dir.join("keys.json"));
    std::env::set_var("HUB_PROVIDER_KEYS", dir.join("provider-keys.json"));
    let at = serve_with(Setup { providers: vec![], added: vec![], table: false });
    // Five cents left: below Venice's floor, so no key is made (Router.Connect) and the shared key answers.
    let (key, _) = inference_router_host::keys::create(&serde_json::json!({"name": "venice floor person", "limit": 0.05})).unwrap();
    let (code, who, _) = chat(at, &key, true);
    println!("below the floor: {code} from {who}");
    assert_eq!((code, who.as_str()), (200, "venice"));
    assert!(!dir.join("provider-keys.json").exists(), "no key was made");
    let left = inference_router_host::keys::cap(&inference_router_host::keys::person(Some(&key)).unwrap()).unwrap();
    println!("limit left on the shared key: {left} of 50000 millionths");
    assert!(left < 50_000, "use of the shared key is metered to the person");
    let _ = std::fs::remove_dir_all(&dir);
}

#[test]
#[ignore]
fn a_person_whose_limit_is_used_up_is_refused() {
    let dir = std::env::temp_dir().join(format!("hh-venice-spent-{}", std::process::id()));
    std::fs::create_dir_all(&dir).unwrap();
    std::env::set_var("HUB_KEYS", dir.join("keys.json"));
    std::env::set_var("HUB_PROVIDER_KEYS", dir.join("provider-keys.json"));
    let at = serve_with(Setup { providers: vec![], added: vec![], table: false });
    // A limit of 200 millionths: about two short calls.
    let (key, _) = inference_router_host::keys::create(&serde_json::json!({"name": "venice spent person", "limit": 0.0002})).unwrap();
    let mut codes = vec![];
    for _ in 0..4 { let (c, _, _) = chat(at, &key, true); codes.push(c); if c != 200 { break } }
    println!("calls until refused: {codes:?}");
    assert!(codes.iter().filter(|c| **c == 200).count() <= 2 && *codes.last().unwrap() != 200, "spending stops at the person's limit");
    let _ = std::fs::remove_dir_all(&dir);
}
