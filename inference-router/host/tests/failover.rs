//! Failover through the router, over two stand-in providers on this machine: the first answers with a given status,
//! the second with a reply. Whether the router moves on is Router.Meter's answer (statusAction), as LexLean exported it.
//! Needs the rules app on 127.0.0.1:8788 (prism-code run play.holo --port 8788); run with `cargo test -- --ignored`.
use inference_router_host::serve::{serve_with, Setup};
use std::io::{BufRead, BufReader, Read, Write};
use std::net::{TcpListener, TcpStream};

/// A provider that lists model "m" and answers every chat with `status`.
fn provider(status: u16) -> u16 {
    let listener = TcpListener::bind("127.0.0.1:0").unwrap();
    let port = listener.local_addr().unwrap().port();
    std::thread::spawn(move || {
        for mut s in listener.incoming().flatten() {
            let mut r = BufReader::new(s.try_clone().unwrap());
            let (mut first, mut length) = (String::new(), 0usize);
            r.read_line(&mut first).unwrap();
            loop {
                let mut l = String::new();
                if r.read_line(&mut l).unwrap_or(0) == 0 || l.trim().is_empty() { break; }
                if let Some(v) = l.to_ascii_lowercase().strip_prefix("content-length:") { length = v.trim().parse().unwrap_or(0); }
            }
            let mut body = vec![0; length];
            let _ = r.read_exact(&mut body);
            let (code, b) = if first.starts_with("GET") { (200, r#"{"object":"list","data":[{"id":"m","object":"model"}]}"#.to_string()) }
                else if status == 200 { (200, r#"{"id":"x","object":"chat.completion","model":"m","choices":[{"index":0,"message":{"role":"assistant","content":"from the second"},"finish_reason":"stop"}]}"#.to_string()) }
                else { (status, format!(r#"{{"error":"stand-in status {status}"}}"#)) };
            let _ = write!(s, "HTTP/1.1 {code} X\r\nContent-Type: application/json\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{b}", b.len());
        }
    });
    port
}

/// Status and the provider that answered, for a chat sent through the router to `first` then `second`.
fn through(first: u16) -> (u16, String) {
    let (a, b) = (format!("fa{first}"), format!("fb{first}"));
    assert!(inference_router_host::hub::add(&a, &format!("http://127.0.0.1:{}/v1", provider(first)), "k"));
    assert!(inference_router_host::hub::add(&b, &format!("http://127.0.0.1:{}/v1", provider(200)), "k"));
    let at = serve_with(Setup { providers: vec![], added: vec![], table: false });
    let body = format!(r#"{{"model":"m","messages":[{{"role":"user","content":"hi"}}],"provider":{{"only":["{a}","{b}"]}}}}"#);
    let mut s = TcpStream::connect(at).unwrap();
    write!(s, "POST /api/v1/chat/completions HTTP/1.1\r\nHost: x\r\nAuthorization: Bearer {}\r\nContent-Type: application/json\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{body}",
           inference_router_host::hub::device_key(), body.len()).unwrap();
    let mut all = String::new();
    s.read_to_string(&mut all).unwrap();
    let code = all[9..12].parse().unwrap();
    let who = all.lines().find_map(|l| l.strip_prefix("X-Holohub-Provider: ")).unwrap_or("").to_string();
    (code, who)
}

#[test]
#[ignore]
fn a_providers_own_failure_moves_to_the_next() {
    for status in [500, 502, 503, 404, 429] {
        assert_eq!(through(status), (200, format!("fb{status}")), "status {status}");
    }
}

#[test]
#[ignore]
fn a_spend_limit_a_malformed_request_or_a_too_large_one_stops_at_the_first() {
    for status in [402, 400, 413] {
        assert_eq!(through(status), (status, format!("fa{status}")), "status {status}");
    }
}

#[test]
fn the_exported_rule_answers_as_the_model_proves() {
    use inference_router_host::connect::after;
    for s in [200, 201, 299] { assert_eq!(after(s, false), 0); assert_eq!(after(s, true), 0); }
    for s in [400, 402, 413] { assert_eq!(after(s, false), 2); }
    for s in [401, 403, 404, 429, 500, 502, 503, 504] { assert_eq!(after(s, false), 1); }
    for s in [0, 400, 402, 429, 500] { assert_ne!(after(s, true), 1, "a started reply never moves on"); }
}
