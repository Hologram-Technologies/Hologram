// One HoloHub key for every provider: made, read, used, switched off and deleted through the routes OpenRouter's API uses.
use inference_router_host::keys;
use inference_router_host::provider::{spawn, Conduct};
use inference_router_host::serve::serve;
use std::io::{Read, Write};
use std::net::{SocketAddr, TcpStream};

fn call(address: SocketAddr, method: &str, path: &str, key: &str, body: &str) -> (u16, serde_json::Value) {
    let mut s = TcpStream::connect(address).expect("connect");
    let auth = if key.is_empty() { String::new() } else { format!("Authorization: Bearer {key}\r\n") };
    write!(s, "{method} {path} HTTP/1.1\r\nHost: localhost\r\n{auth}Content-Type: application/json\r\nContent-Length: {}\r\n\r\n{body}", body.len()).unwrap();
    let mut all = String::new();
    s.read_to_string(&mut all).unwrap();
    let (head, body) = all.split_once("\r\n\r\n").expect("a head and a body");
    (head.split_whitespace().nth(1).unwrap().parse().unwrap(), serde_json::from_str(body).unwrap_or(serde_json::Value::Null))
}

#[test]
fn the_hub_key_word_answers_every_example_of_its_table() {
    let spec: serde_json::Value = serde_json::from_str(include_str!("../../tools/specs/hubKey.json")).unwrap();
    for e in spec["examples"].as_array().unwrap() {
        assert_eq!(inference_router_host::hub_key(e["request"].as_str().unwrap()).as_deref(), e["response"].as_str(), "{}", e["request"]);
    }
}

#[test]
fn cost_and_dollars_are_whole_numbers() {
    assert_eq!(keys::cost(1_000_000, 0, 365_000, 0), Some(365_000));
    assert_eq!(keys::cost(1, 1, 1, 1), Some(1), "a part of a millionth is rounded up");
    assert_eq!(keys::cost(0, 0, 9, 9), Some(0));
    assert_eq!(keys::millionths("5"), Some(5_000_000));
    assert_eq!(keys::millionths("0.25"), Some(250_000));
    assert_eq!(keys::millionths("1e3"), None);
    assert_eq!(keys::millionths("0.0000001"), None);
    assert!(keys::shaped(&format!("hh_sk_{}", "a1".repeat(32))));
    for bad in ["hh_sk_", "hh_sk_ABCD", &format!("hh_sk_{}", "g".repeat(64)), &format!("sk-or-{}", "a".repeat(64)), &format!("hh_sk_{}", "a".repeat(65))] {
        assert!(!keys::shaped(bad), "{bad}");
    }
}

#[test]
fn one_key_is_made_used_switched_off_and_deleted() {
    let file = std::env::temp_dir().join(format!("hub-keys-{}.json", std::process::id()));
    let _ = std::fs::remove_file(&file);
    std::env::set_var("HUB_KEYS", &file);
    let address = serve(vec![spawn(81, Conduct::Honest)]);

    let (status, made) = call(address, "POST", "/api/v1/keys", "", r#"{"name":"My key","limit":0.5}"#);
    assert_eq!(status, 201, "{made}");
    let key = made["key"].as_str().unwrap().to_string();
    assert!(key.starts_with("hh_sk_") && key.len() == 70);
    assert_eq!(made["data"]["label"].as_str().unwrap(), format!("hh_sk_...{}", &key[66..]));
    assert_eq!(made["data"]["limit"], serde_json::json!(0.5));
    let at = made["data"]["created_at"].as_str().unwrap();
    assert!(at.len() == 20 && at.ends_with('Z') && at.as_bytes()[10] == b'T', "{at}");
    assert!(made["data"]["last_used_at"].is_null() && made["data"]["tags"].as_array().unwrap().is_empty());
    assert!(!std::fs::read_to_string(&file).unwrap().contains(&key), "the key itself is never kept");

    let (status, me) = call(address, "GET", "/api/v1/key", &key, "");
    assert_eq!(status, 200);
    assert_eq!(me["data"]["usage"], serde_json::json!(0.0));
    assert_eq!(me["data"]["limit_remaining"], serde_json::json!(0.5));
    let (status, credit) = call(address, "GET", "/api/v1/credits", &key, "");
    assert_eq!((status, credit["data"]["total_credits"].as_f64()), (200, Some(0.0)));

    let chat = r#"{"model":"stand-in","messages":[{"role":"user","content":"Hello"}]}"#;
    assert_eq!(call(address, "POST", "/api/v1/chat/completions", &key, chat).0, 200, "this device answers a live key");

    let refused = |k: &str, status: u16, words: &str| {
        let (got, body) = call(address, "POST", "/api/v1/chat/completions", k, chat);
        assert_eq!(got, status, "{k}: {body}");
        assert!(body["error"]["message"].as_str().unwrap().contains(words), "{body}");
    };
    refused("hh_sk_short", 401, "not a HoloHub key");
    refused(&format!("hh_sk_{}", "0".repeat(64)), 401, "not known here");

    let (_, list) = call(address, "GET", "/api/v1/keys", "", "");
    let hash = list["data"][0]["hash"].as_str().unwrap().to_string();
    assert_eq!(list["data"][0]["name"], "My key");
    assert!(list["data"][0]["last_used_at"].is_string(), "a key admitted for a request has a time it was last used");
    let (status, off) = call(address, "PATCH", &format!("/api/v1/keys/{hash}"), "", r#"{"disabled":true}"#);
    assert_eq!((status, off["data"]["disabled"].as_bool()), (200, Some(true)));
    refused(&key, 403, "switched off");
    assert_eq!(call(address, "PATCH", &format!("/api/v1/keys/{hash}"), "", r#"{"limit":"lots"}"#).0, 400);

    assert_eq!(call(address, "DELETE", &format!("/api/v1/keys/{hash}"), "", "").0, 200);
    refused(&key, 401, "not known here");
    assert_eq!(call(address, "GET", &format!("/api/v1/keys/{hash}"), "", "").0, 404);
    let _ = std::fs::remove_file(&file);
}

