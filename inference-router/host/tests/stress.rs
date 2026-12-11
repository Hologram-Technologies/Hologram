// Load on the chat endpoint over 127.0.0.1. Run with: cargo test --release --test stress -- --ignored --nocapture
// Every reply is checked against the engine's own text, so a wrong token under load fails the run.
use inference_router_host::provider::{engine_token, spawn, state_at, Conduct};
use inference_router_host::serve::serve;
use std::io::{Read, Write};
use std::net::{SocketAddr, TcpStream};
use std::time::{Duration, Instant};

const TOKENS: u64 = 16;

fn seed_of(messages: &str) -> u64 {
    let value: serde_json::Value = serde_json::from_str(messages).unwrap();
    let digest = blake3::hash(&serde_json::to_vec(&value).unwrap());
    u32::from_be_bytes(digest.as_bytes()[..4].try_into().unwrap()) as u64
}

/// One streamed request. Ok(time taken) when the text is the engine's and the done line closed it.
fn one(address: SocketAddr, n: usize) -> Result<Duration, String> {
    let messages = format!(r#"[{{"role":"user","content":"request {n}"}}]"#);
    let body = format!(r#"{{"model":"stand-in","stream":true,"max_tokens":{TOKENS},"messages":{messages}}}"#);
    let start = Instant::now();
    let mut s = TcpStream::connect(address).map_err(|e| format!("connect: {e}"))?;
    write!(s, "POST /v1/chat/completions HTTP/1.1\r\nHost: localhost\r\nContent-Length: {}\r\n\r\n{body}", body.len()).map_err(|e| format!("write: {e}"))?;
    let mut all = String::new();
    s.read_to_string(&mut all).map_err(|e| format!("read: {e}"))?;
    let taken = start.elapsed();
    let (_, events) = all.split_once("\r\n\r\n").ok_or("no body")?;
    if !events.ends_with("data: [DONE]\n\n") { return Err(format!("request {n} did not finish")); }
    let text: String = events.split("\n\n").filter_map(|l| l.strip_prefix("data: {"))
        .filter_map(|l| serde_json::from_str::<serde_json::Value>(&format!("{{{l}")).ok())
        .filter_map(|e| e["choices"][0]["delta"]["content"].as_str().map(str::to_string)).collect();
    let seed = seed_of(&messages);
    let expected: String = (0..TOKENS).map(|p| format!("{} ", engine_token(state_at(seed, p)))).collect();
    if text == expected { Ok(taken) } else { Err(format!("request {n}: wrong text")) }
}

fn load(name: &str, address: SocketAddr, clients: usize, each: usize) {
    let start = Instant::now();
    let handles: Vec<_> = (0..clients).map(|c| std::thread::spawn(move || (0..each).map(|i| one(address, c * each + i)).collect::<Vec<_>>())).collect();
    let results: Vec<_> = handles.into_iter().flat_map(|h| h.join().expect("a client thread")).collect();
    let wall = start.elapsed().as_secs_f64();
    let mut times: Vec<f64> = results.iter().filter_map(|r| r.as_ref().ok()).map(|d| d.as_secs_f64() * 1000.0).collect();
    times.sort_by(|a, b| a.partial_cmp(b).unwrap());
    let failures: Vec<&String> = results.iter().filter_map(|r| r.as_ref().err()).collect();
    let at = |q: f64| times.get(((times.len() as f64 - 1.0) * q) as usize).copied().unwrap_or(0.0);
    println!("{name}: {} requests, {clients} at once, {} failed, {:.1} s, {:.0} requests/s, {:.0} tokens/s, median {:.1} ms, 99th {:.1} ms, slowest {:.1} ms",
        results.len(), failures.len(), wall, results.len() as f64 / wall, (times.len() as u64 * TOKENS) as f64 / wall, at(0.5), at(0.99), at(1.0));
    assert!(failures.is_empty(), "{:?}", &failures[..failures.len().min(5)]);
}

#[test]
#[ignore]
fn load_with_honest_lying_and_dropping_providers() {
    load("two honest providers", serve(vec![spawn(61, Conduct::Honest), spawn(62, Conduct::Honest)]), 32, 50);
    load("a liar from token 5, then an honest one", serve(vec![spawn(63, Conduct::LiesFrom(5)), spawn(64, Conduct::Honest)]), 32, 50);
    load("two that drop at token 4, then an honest one", serve(vec![spawn(65, Conduct::DropsAt(4)), spawn(66, Conduct::DropsAt(4)), spawn(67, Conduct::Honest)]), 32, 50);
    load("two honest providers, 128 at once", serve(vec![spawn(68, Conduct::Honest), spawn(69, Conduct::Honest)]), 128, 20);
}
