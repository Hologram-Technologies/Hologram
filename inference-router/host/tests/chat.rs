// The chat endpoint on 127.0.0.1: a client that speaks the common chat-completions shape gets the router's reply.
use inference_router_host::provider::{engine_token, spawn, state_at, Conduct};
use inference_router_host::serve::serve;
use std::io::{Read, Write};
use std::net::{SocketAddr, TcpStream};

fn call(address: SocketAddr, method: &str, path: &str, body: &str) -> (String, String) {
    let mut s = TcpStream::connect(address).expect("connect");
    write!(s, "{method} {path} HTTP/1.1\r\nHost: localhost\r\nContent-Type: application/json\r\nContent-Length: {}\r\n\r\n{body}", body.len()).unwrap();
    let mut all = String::new();
    s.read_to_string(&mut all).unwrap();
    let (head, body) = all.split_once("\r\n\r\n").expect("a head and a body");
    (head.lines().next().unwrap().to_string(), body.to_string())
}

fn seed_of(messages: &str) -> u64 {
    let value: serde_json::Value = serde_json::from_str(messages).unwrap();
    let digest = blake3::hash(&serde_json::to_vec(&value).unwrap());
    u32::from_be_bytes(digest.as_bytes()[..4].try_into().unwrap()) as u64
}

const MESSAGES: &str = r#"[{"role":"user","content":"hello"}]"#;
fn expected(count: u64) -> Vec<u64> { (0..count).map(|p| engine_token(state_at(seed_of(MESSAGES), p))).collect() }
fn text_of(tokens: &[u64]) -> String { tokens.iter().map(|t| format!("{t} ")).collect() }

/// The events of a stream, each parsed as JSON, and whether the done line closed it.
fn events(body: &str) -> (Vec<serde_json::Value>, bool) {
    let lines: Vec<&str> = body.split("\n\n").filter(|l| !l.is_empty()).map(|l| l.strip_prefix("data: ").expect("a data line")).collect();
    let done = lines.last() == Some(&"[DONE]");
    (lines.iter().filter(|l| **l != "[DONE]").map(|l| serde_json::from_str(l).expect("an event is JSON")).collect(), done)
}

#[test]
fn a_streamed_reply_is_the_engine_text_with_its_evidence() {
    let address = serve(vec![spawn(41, Conduct::Honest), spawn(42, Conduct::Honest)]);
    let (status, body) = call(address, "POST", "/v1/chat/completions", &format!(r#"{{"model":"stand-in","stream":true,"max_tokens":9,"messages":{MESSAGES}}}"#));
    assert!(status.contains("200"), "{status}");
    let (events, done) = events(&body);
    assert!(done);
    assert_eq!(events.len(), 10, "nine tokens and the stop event");
    let text: String = events.iter().filter_map(|e| e["choices"][0]["delta"]["content"].as_str()).collect();
    assert_eq!(text, text_of(&expected(9)));
    assert_eq!(events[0]["choices"][0]["delta"]["role"], "assistant");
    assert!(events[1]["choices"][0]["delta"].get("role").is_none());
    assert!(events[..9].iter().all(|e| e["evidence"] == "checkable" && e["object"] == "chat.completion.chunk"));
    assert_eq!(events[9]["choices"][0]["finish_reason"], "stop");
    assert_eq!(events[9]["usage"]["completion_tokens"], 9);
    for e in &events { for k in ["id", "choices", "created", "model", "object"] { assert!(e.get(k).is_some(), "a chunk has {k}"); } }
}

#[test]
fn a_liar_changes_no_text_and_its_token_reads_recomputed() {
    let address = serve(vec![spawn(43, Conduct::LiesFrom(3)), spawn(44, Conduct::Honest)]);
    let (_, body) = call(address, "POST", "/v1/chat/completions", &format!(r#"{{"model":"stand-in","stream":true,"max_tokens":6,"messages":{MESSAGES}}}"#));
    let (events, done) = events(&body);
    assert!(done);
    let text: String = events.iter().filter_map(|e| e["choices"][0]["delta"]["content"].as_str()).collect();
    assert_eq!(text, text_of(&expected(6)));
    assert_eq!(events[3]["evidence"], "recomputed");
}

#[test]
fn a_whole_reply_carries_its_weakest_label() {
    let address = serve(vec![spawn(45, Conduct::Honest)]);
    let (status, body) = call(address, "POST", "/v1/chat/completions", &format!(r#"{{"model":"stand-in","max_tokens":5,"messages":{MESSAGES}}}"#));
    assert!(status.contains("200"), "{status}");
    let reply: serde_json::Value = serde_json::from_str(&body).unwrap();
    assert_eq!(reply["choices"][0]["message"]["content"], text_of(&expected(5)));
    assert_eq!(reply["object"], "chat.completion");
    assert_eq!(reply["evidence"], "checkable");
    for k in ["id", "choices", "created", "model", "object", "system_fingerprint"] { assert!(reply.get(k).is_some(), "a reply has {k}"); }
    assert_eq!(reply["usage"]["total_tokens"], 5);
}

#[test]
fn a_reply_that_cannot_finish_says_so() {
    let address = serve(vec![spawn(46, Conduct::DropsAt(2))]);
    let body_in = format!(r#"{{"model":"stand-in","stream":true,"max_tokens":6,"messages":{MESSAGES}}}"#);
    let (_, body) = call(address, "POST", "/v1/chat/completions", &body_in);
    let (events, done) = events(&body);
    assert!(!done, "a failed reply does not end with the done line");
    assert_eq!(events.len(), 3, "two tokens were released before the provider dropped, then the error");
    assert_eq!(events.last().unwrap()["error"]["code"], 502);
    let (status, body) = call(address, "POST", "/v1/chat/completions", &body_in.replace(r#""stream":true,"#, ""));
    assert!(status.contains("502"), "{status}");
    assert_eq!(serde_json::from_str::<serde_json::Value>(&body).unwrap()["error"]["code"], 502);
}

#[test]
fn requests_it_cannot_take_are_refused_in_the_same_shape() {
    let address = serve(vec![spawn(47, Conduct::Honest)]);
    let error = |body: &str| serde_json::from_str::<serde_json::Value>(body).unwrap()["error"].clone();
    let (status, body) = call(address, "POST", "/v1/chat/completions", "not json");
    assert!(status.contains("400"), "{status}");
    assert_eq!(error(&body)["code"], 400);
    let (status, body) = call(address, "POST", "/v1/chat/completions", &format!(r#"{{"model":"other","messages":{MESSAGES}}}"#));
    assert!(status.contains("404"), "{status}");
    assert_eq!(error(&body)["code"], 404);
    let (status, _) = call(address, "POST", "/v1/chat/completions", r#"{"model":"stand-in","messages":[]}"#);
    assert!(status.contains("400"), "{status}");
    let (status, body) = call(address, "GET", "/v1/models", "");
    assert!(status.contains("200"), "{status}");
    assert_eq!(serde_json::from_str::<serde_json::Value>(&body).unwrap()["data"][0]["id"], "stand-in");
}
