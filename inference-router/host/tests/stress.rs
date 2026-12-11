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
    // A reply the endpoint itself ends with its error, as when a provider cannot be reached, is told apart from a wrong one.
    if events.contains(r#"{"error":{"code":502"#) { return Err("refused".to_string()); }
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
    let refused = failures.iter().filter(|f| f.as_str() == "refused").count();
    let failures: Vec<&String> = failures.into_iter().filter(|f| f.as_str() != "refused").collect();
    println!("  of the failed: {refused} ended by the endpoint with its error (a provider could not be reached), {} wrong or cut short", failures.len());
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

/// A small generator, fixed seed, so a failing run can be run again.
struct Rng(u64);
impl Rng {
    fn next(&mut self) -> u64 { self.0 ^= self.0 << 13; self.0 ^= self.0 >> 7; self.0 ^= self.0 << 17; self.0 }
    fn below(&mut self, n: u64) -> u64 { self.next() % n }
    fn bytes(&mut self, n: usize) -> Vec<u8> { (0..n).map(|_| self.next() as u8).collect() }
}

fn raw(address: SocketAddr, bytes: &[u8], close_write: bool) -> Vec<u8> {
    let Ok(mut s) = TcpStream::connect(address) else { return vec![] };
    let _ = s.set_read_timeout(Some(Duration::from_secs(5)));
    let _ = s.write_all(bytes);
    if close_write { let _ = s.shutdown(std::net::Shutdown::Write); }
    let mut all = Vec::new();
    let _ = s.read_to_end(&mut all);
    all
}

fn status(reply: &[u8]) -> u16 { std::str::from_utf8(reply.get(9..12).unwrap_or(b"000")).ok().and_then(|s| s.parse().ok()).unwrap_or(0) }

#[test]
#[ignore]
fn the_exported_models_take_any_bytes() {
    // No input makes a model fail or serve what its table does not name.
    let mut rng = Rng(0x2026_1211);
    let (mut routed, mut said) = ([0u64; 5], 0u64);
    let paths = ["/api/v1/chat/completions", "/v1/models", "/api/v1/models", "/v1/chat/completions", "/api/v1/keys", "/api/v1/"];
    for i in 0..2_000_000u64 {
        let mut input = if i % 3 == 0 { let p = paths[rng.below(6) as usize].as_bytes(); [&[rng.below(7) as u8][..], p].concat() } else { let n = rng.below(40) as usize; rng.bytes(n) };
        if i % 3 == 0 && rng.below(2) == 0 { let at = rng.below(input.len() as u64) as usize; input[at] ^= 1 << rng.below(8); }
        let out = uor_surface_route::run(uor_surface_route::Bytes::lit(&input)).expect("route does not fail").octets().to_vec();
        assert_eq!(out.len(), 1);
        let code = if out[0] == 0xff { 0 } else { out[0] };
        assert!(code <= 7, "{input:?} gave {out:?}");
        routed[(code as usize).min(4)] += 1;
        // a request is served only when it is exactly a served method and path
        let text = &input[1.min(input.len())..];
        let exact = |m: u8, p: &str| input.first() == Some(&m) && (text == format!("/api/v1{p}").as_bytes() || text == format!("/v1{p}").as_bytes());
        assert_eq!(code == 1, exact(2, "/chat/completions"), "{input:?}");
        assert_eq!(code == 2, exact(1, "/models"), "{input:?}");
        let n = rng.below(24) as usize;
        let mut asked = rng.bytes(n);
        if !asked.is_empty() { asked[0] %= 8; }
        let reply = uor_wire_say::run(uor_wire_say::Bytes::lit(&asked)).expect("say does not fail").octets().to_vec();
        assert!(!reply.is_empty());
        said += (reply != [0xff]) as u64;
        let _ = uor_local_tool::run(uor_local_tool::Bytes::lit(&asked)).expect("tool does not fail");
        let _ = uor_token_decode::run(uor_token_decode::Bytes::lit(&input));
    }
    println!("models under random input: 2000000 rounds; route answered unknown {} chat {} models {} not offered {} wrong method {}; say understood {said}", routed[0], routed[1], routed[2], routed[3], routed[4]);
    assert!(routed[1] > 0 && routed[2] > 0 && routed[3] > 0 && routed[4] > 0);
}

#[test]
#[ignore]
fn hostile_and_broken_clients_do_not_stop_the_endpoint() {
    let address = serve(vec![spawn(71, Conduct::Honest), spawn(72, Conduct::Honest)]);
    let mut rng = Rng(7);
    let good = |n| one(address, n).is_ok();
    assert!(good(0));
    let mut seen = std::collections::BTreeMap::new();
    let handles: Vec<_> = (0..16u64).map(|t| { let mut rng = Rng(100 + t); std::thread::spawn(move || {
        let mut out = vec![];
        for _ in 0..250 {
            let kind = rng.below(8);
            let body = match kind {
                0 => { let n = rng.below(600) as usize; rng.bytes(n) }                                            // noise
                1 => b"POST /v1/chat/completions HTTP/1.1\r\nContent-Length: 100000\r\n\r\n{".to_vec(), // promises a body, sends none
                2 => { let n = rng.below(60000) as usize; format!("GET /{} HTTP/1.1\r\n\r\n", "a".repeat(n)).into_bytes() } // a very long path
                3 => b"POST /v1/chat/completions HTTP/1.1\r\nContent-Length: 99999999999\r\n\r\n".to_vec(),   // a body too large to take
                4 => { let n = rng.below(200) as usize; let j = rng.bytes(n); [format!("POST /v1/chat/completions HTTP/1.1\r\nContent-Length: {}\r\n\r\n", j.len()).as_bytes(), &j[..]].concat() }
                5 => { let j = format!(r#"{{"model":"stand-in","max_tokens":{},"stream":"yes","messages":[{{"role":{}}}]}}"#, rng.next(), rng.below(9)); format!("POST /api/v1/chat/completions HTTP/1.1\r\nContent-Length: {}\r\n\r\n{j}", j.len()).into_bytes() }
                6 => b"POST /v1/chat/completions HTTP/1.1\r\nContent-Length: 2\r\n\r\n[]".to_vec(),
                _ => Vec::new(),                                                                    // connects and says nothing
            };
            out.push((kind, status(&raw(address, &body, true))));
        }
        out
    })}).collect();
    for h in handles { for (kind, code) in h.join().expect("a hostile client thread") { *seen.entry((kind, code)).or_insert(0u32) += 1; } }
    println!("hostile clients: 4000 requests of 8 kinds, (kind, status) counts: {seen:?}");
    assert!(seen.keys().all(|(_, code)| [0, 200, 400, 404, 405, 501].contains(code)), "{seen:?}");
    // the endpoint still serves right text afterwards, and under load beside more noise
    let noise = std::thread::spawn(move || for _ in 0..500 { let n = rng.below(300) as usize; let b = rng.bytes(n); raw(address, &b, true); });
    load("honest providers while noise arrives", address, 32, 25);
    noise.join().unwrap();
    assert!(good(1));
}

#[test]
#[ignore]
fn a_long_mixed_run_stays_right() {
    // Every kind of request the endpoint knows, from 48 clients at once, for 30 seconds, over providers of every conduct.
    let address = serve(vec![spawn(73, Conduct::LiesFrom(9)), spawn(74, Conduct::DropsAt(6)), spawn(75, Conduct::Honest), spawn(76, Conduct::Honest)]);
    let until = Instant::now() + Duration::from_secs(30);
    let handles: Vec<_> = (0..48usize).map(|c| std::thread::spawn(move || {
        let (mut done, mut wrong, mut n) = ([0u64; 5], vec![], c * 1_000_000);
        while Instant::now() < until {
            n += 1;
            let get = |path: &str| status(&raw(address, format!("GET {path} HTTP/1.1\r\n\r\n").as_bytes(), false));
            let ok = match n % 5 {
                0 | 1 => one(address, n).map(|_| ()),
                2 => (get("/api/v1/models") == 200).then_some(()).ok_or("models".to_string()),
                3 => (get("/api/v1/credits") == 501).then_some(()).ok_or("credits".to_string()),
                _ => { let b = r#"{"messages":[{"role":"user","content":"x"}],"provider":{"data_collection":"deny"}}"#;
                       (status(&raw(address, format!("POST /api/v1/chat/completions HTTP/1.1\r\nContent-Length: {}\r\n\r\n{b}", b.len()).as_bytes(), false)) == 503).then_some(()).ok_or("private".to_string()) }
            };
            match ok { Ok(()) => done[n % 5] += 1, Err(e) => wrong.push(e) }
        }
        (done, wrong)
    })).collect();
    let (mut done, mut wrong) = ([0u64; 5], vec![]);
    for h in handles { let (d, w) = h.join().expect("a client thread"); for i in 0..5 { done[i] += d[i]; } wrong.extend(w); }
    println!("mixed run, 30 s, 48 at once: {} streamed replies right, {} model lists, {} not-offered answers, {} private prompts refused, {} wrong",
        done[0] + done[1], done[2], done[3], done[4], wrong.len());
    assert!(wrong.is_empty(), "{:?}", &wrong[..wrong.len().min(5)]);
}

#[test]
#[ignore]
fn many_at_once() {
    let address = serve(vec![spawn(77, Conduct::Honest), spawn(78, Conduct::Honest)]);
    load("two honest providers, 512 at once", address, 512, 8);
}
