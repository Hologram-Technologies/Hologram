//! One button to a streamed reply, on loopback: the test of the path a person takes on a model page.
//! A press asks the rules app for a free, capped allowance (sponsorRule, play/app/src/App.lex.tex), streams the
//! first tokens from a stand-in provider under that cap, and lets this device's real integer engine follow the
//! same tokens and lead once the allowance ends. Every token reaches the page as one `hologram.token/1` record
//! (encoded and read only by the Rust that LexLean exported from TokenRecord) with its κ, the BLAKE3 of its
//! block, and the page checks each one on arrival.
//! Hand-written edges, named: sockets and HTTP, BLAKE3, the stand-in provider's pacing, the token text table.
//! Test stage: one prompt, one model, one person, loopback only.
use crate::wire::{hex, name, Hash, Record};
use std::io::{BufRead, BufReader, Read, Write};
use std::net::TcpStream;
use std::sync::mpsc;
use std::sync::{Mutex, OnceLock};
use std::time::{Duration, Instant};

/// The free allowance the sponsor still has, in tokens, and whether this person holds a free key now.
static SPONSOR: Mutex<(u32, bool)> = Mutex::new((2000, false));
/// Tokens a free key carries.
const ASK: u32 = 24;

struct Setup { dir: String, device: u16, model: Hash, ids: Vec<u64>, end: u64, reply: Vec<u64>, words: Vec<Vec<u8>> }

fn setup() -> Option<&'static Setup> {
    static S: OnceLock<Option<Setup>> = OnceLock::new();
    S.get_or_init(|| {
        let dir = std::env::var("HUB_QWEN_DIR").ok()?;
        let device = std::env::var("HUB_DEVICE").ok()?.parse().ok()?;
        let reply: serde_json::Value = serde_json::from_str(&std::fs::read_to_string(format!("{dir}/reply.json")).ok()?).ok()?;
        let nums = |v: &serde_json::Value| v.as_array().map(|a| a.iter().filter_map(|x| x.as_u64()).collect::<Vec<_>>()).unwrap_or_default();
        let words = std::fs::read_to_string(format!("{dir}/tokens.txt")).ok()?.lines()
            .map(|l| (0..l.len() / 2).filter_map(|i| u8::from_str_radix(&l[2 * i..2 * i + 2], 16).ok()).collect()).collect();
        // The model is named by the root of its file's piece tree (hologram-compute), read once.
        let mut file = std::fs::File::open(format!("{dir}/model.safetensors")).ok()?;
        let t = Instant::now();
        let root: Hash = crate::fill::table_of(&mut file).ok()?.root();
        eprintln!("model root read in {} ms", t.elapsed().as_millis());
        Some(Setup { dir, device, model: root, ids: nums(&reply["ids"]), end: reply["end"].as_u64()?, reply: nums(&reply["reply"]), words })
    }).as_ref()
}

fn device(port: u16, path: &str) -> Option<serde_json::Value> {
    let mut s = TcpStream::connect(("127.0.0.1", port)).ok()?;
    // One write: the device reads its request in one read.
    s.write_all(format!("GET {path} HTTP/1.1\r\nHost: device\r\nConnection: close\r\n\r\n").as_bytes()).ok()?;
    let mut all = String::new();
    s.read_to_string(&mut all).ok()?;
    serde_json::from_str(all.split("\r\n\r\n").nth(1)?).ok()
}

fn event(out: &mut TcpStream, json: &str) -> std::io::Result<()> { write!(out, "data: {json}\n\n")?; out.flush() }

/// The request as an object: the model's name, the prompt's token ids and how many tokens are asked.
fn request_block(s: &Setup) -> Vec<u8> {
    let mut body = vec![2u8];
    body.extend_from_slice(&s.model);
    for id in &s.ids { body.extend_from_slice(&(*id as u32).to_be_bytes()); }
    crate::wire::object_of(&body)
}

pub fn page() -> &'static str { include_str!("onebutton.html") }

/// The streamed run. `plant` is the position whose record is sent once with a changed token and its original κ.
pub fn run(out: &mut TcpStream, plant: Option<u64>) -> std::io::Result<()> {
    write!(out, "HTTP/1.1 200 OK\r\nContent-Type: text/event-stream\r\nCache-Control: no-store\r\nConnection: close\r\n\r\n")?;
    let Some(s) = setup() else { return event(out, "{\"kind\":\"error\",\"why\":\"no model or device configured\"}") };
    let t0 = Instant::now();
    let ms = || t0.elapsed().as_millis();
    let request = request_block(s);
    let request_k = name(&request);
    event(out, &format!("{{\"kind\":\"request\",\"k\":\"{}\",\"block\":\"{}\",\"model\":\"{}\",\"ms\":{}}}", hex(&request_k), hex(&request), hex(&s.model), ms()))?;

    // The free allowance: the rules app decides; nothing here does.
    let (left, active) = *SPONSOR.lock().unwrap();
    let asked = format!("a{:04}{:02}{}", left.min(9999), ASK, active as u8);
    let answer = crate::fill::rule(&asked).unwrap_or_default();
    let cap = if answer == "issue" { *SPONSOR.lock().unwrap() = (left - ASK, true); ASK } else { 0 };
    event(out, &format!("{{\"kind\":\"sponsor\",\"asked\":\"{asked}\",\"answer\":\"{answer}\",\"cap\":{cap},\"left\":{},\"ms\":{}}}", left - cap, ms()))?;

    // This device follows from the press: the prompt first, then every token the provider gives.
    let (to_device, from_provider) = mpsc::channel::<u64>();
    let (to_page, device_out) = mpsc::channel::<(u64, u64, u128)>();
    let (dir_ok, port, ids, end, total) = (!s.dir.is_empty(), s.device, s.ids.clone(), s.end, s.reply.len() as u64);
    let follow_start = Instant::now();
    let follower = std::thread::spawn(move || {
        if !dir_ok || device(port, "/reset").is_none() { eprintln!("device not reachable"); return; }
        let mut next = 0;
        for id in &ids { next = device(port, &format!("/feed/{id}")).and_then(|v| v["next"].as_u64()).unwrap_or(0); }
        let mut position = 0u64;
        let mut last_in = *ids.last().unwrap_or(&0);
        // Follow: feed what the provider gave, until it stops.
        for t in from_provider.iter() {
            if t != next { eprintln!("device follow stopped: provider gave {t}, this engine {next}"); return; } // another token than this engine: stop following
            last_in = t;
            next = device(port, &format!("/feed/{t}")).and_then(|v| v["next"].as_u64()).unwrap_or(0);
            position += 1;
        }
        // Lead: the allowance is spent; this device continues from where the provider stopped.
        while position < total && next != end {
            let _ = to_page.send((last_in, next, follow_start.elapsed().as_millis()));
            last_in = next;
            next = device(port, &format!("/feed/{next}")).and_then(|v| v["next"].as_u64()).unwrap_or(end);
            position += 1;
        }
    });

    let mut prev = request_k;
    let mut position = 0u64;
    let send = |out: &mut TcpStream, from: &str, token_in: u64, token_out: u64, prev: &mut Hash, position: &mut u64| -> std::io::Result<()> {
        let r = Record { prev: *prev, model: s.model, position: *position, token_in, token_out, state_before: [0; 32], state_after: [0; 32] };
        let block = r.block();
        // Read back by the LexLean-exported decoder before it leaves: what is sent is what the model would produce.
        if Record::parse(&block).as_ref() != Some(&r) { return event(out, "{\"kind\":\"error\",\"why\":\"record does not read back\"}"); }
        let k = name(&block);
        if plant == Some(*position) {
            let mut wrong = r.clone(); wrong.token_out = token_out ^ 1;
            event(out, &format!("{{\"kind\":\"token\",\"from\":\"{from}\",\"k\":\"{}\",\"block\":\"{}\",\"ms\":{}}}", hex(&k), hex(&wrong.block()), t0.elapsed().as_millis()))?;
        }
        let text = s.words.get(token_out as usize).map(|w| String::from_utf8_lossy(w).into_owned()).unwrap_or_default();
        event(out, &format!("{{\"kind\":\"token\",\"from\":\"{from}\",\"k\":\"{}\",\"block\":\"{}\",\"text\":{},\"ms\":{}}}",
            hex(&k), hex(&block), serde_json::Value::String(text), t0.elapsed().as_millis()))?;
        *prev = k; *position += 1;
        Ok(())
    };

    // The stand-in provider: the same exact engine's tokens (recorded from this machine's real engine), paced like a
    // fast remote provider, and never past the cap the allowance gave.
    let mut last_in = *s.ids.last().unwrap_or(&0);
    for &t in s.reply.iter().take(cap as usize) {
        std::thread::sleep(Duration::from_millis(30));
        send(out, "provider", last_in, t, &mut prev, &mut position)?;
        let _ = to_device.send(t);
        last_in = t;
    }
    drop(to_device);
    event(out, &format!("{{\"kind\":\"allowance\",\"spent\":{cap},\"ms\":{}}}", ms()))?;
    for (token_in, token_out, _) in device_out.iter() {
        send(out, "device", token_in, token_out, &mut prev, &mut position)?;
    }
    let _ = follower.join();
    SPONSOR.lock().unwrap().1 = false;
    event(out, &format!("{{\"kind\":\"done\",\"ms\":{}}}", ms()))
}

/// prism-code's own browser files, for the page's BLAKE3 (an edge, named); served from a folder given at start.
pub fn module(out: &mut TcpStream, file: &str) -> std::io::Result<bool> {
    let Ok(dir) = std::env::var("HUB_PC_DIR") else { return Ok(false) };
    if !file.chars().all(|c| c.is_ascii_alphanumeric() || "-_.".contains(c)) || !file.ends_with(".mjs") { return Ok(false); }
    let Ok(body) = std::fs::read(format!("{dir}/{file}")) else { return Ok(false) };
    write!(out, "HTTP/1.1 200 OK\r\nContent-Type: text/javascript\r\nContent-Length: {}\r\nConnection: close\r\n\r\n", body.len())?;
    out.write_all(&body)?;
    Ok(true)
}
#[allow(dead_code)]
fn _unused(_: BufReader<TcpStream>) -> Option<()> { let mut l = String::new(); let _ = BufReader::new(TcpStream::connect("127.0.0.1:1").ok()?).read_line(&mut l); None }
