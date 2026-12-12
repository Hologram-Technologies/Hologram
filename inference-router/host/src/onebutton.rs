//! One button to a streamed reply, on loopback: the test of the path a person takes on a model page.
//! A press asks the rules app for a free, capped allowance (sponsorRule, play/app/src/App.lex.tex), streams the
//! first tokens from a stand-in provider under that cap, then hands this device the provider's saved state
//! (State.Saved, checked against its κ on arrival) so its real 8-bit integer engine resumes where the provider
//! stopped, with nothing recomputed. Every token reaches the page as one `hologram.token/1` record
//! (encoded and read only by the Rust that LexLean exported from TokenRecord) with its κ, the BLAKE3 of its
//! block, and the page checks each one on arrival.
//! Hand-written edges, named: sockets and HTTP, BLAKE3, the stand-in provider's pacing and its saved state (made
//! ahead by the same engine's savedAfter, standing in for the state a provider holds), the token text table.
//! Test stage: one prompt, one model, one person, loopback only.
use crate::wire::{hex, name, Hash, Record};
use std::io::{Read, Write};
use std::net::TcpStream;
use std::sync::{Mutex, OnceLock};
use std::time::{Duration, Instant};

/// The free allowance the sponsor still has, in tokens, and whether this person holds a free key now.
static SPONSOR: Mutex<(u32, bool)> = Mutex::new((2000, false));
/// Tokens a free key carries.
const ASK: u32 = 24;

struct Setup { device: u16, model: Hash, ids: Vec<u64>, end: u64, reply: Vec<u64>, words: Vec<Vec<u8>>, state: Vec<u8>, state_k: Hash }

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
        let mut file = std::fs::File::open(format!("{dir}/qwen.gguf")).ok()?;
        let t = Instant::now();
        let root: Hash = crate::fill::table_of(&mut file).ok()?.root();
        eprintln!("model root read in {} ms", t.elapsed().as_millis());
        // The provider's saved state after the prompt and the tokens it gives (all but its last), and the κ it
        // names that state by: one object, the BLAKE3 of its bytes.
        let state = std::fs::read(format!("{dir}/provider.bin")).ok()?;
        let state_k = name(&state);
        Some(Setup { device, model: root, ids: nums(&reply["ids"]), end: reply["end"].as_u64()?, reply: nums(&reply["reply"]), words, state, state_k })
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
/// `plant_state` changes one byte of the handed-over state, which must then be refused.
pub fn run(out: &mut TcpStream, plant: Option<u64>, plant_state: bool) -> std::io::Result<()> {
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

    let mut prev = request_k;
    let mut position = 0u64;
    let send = |out: &mut TcpStream, from: &str, token_in: u64, token_out: u64, state_before: Hash, prev: &mut Hash, position: &mut u64| -> std::io::Result<()> {
        let r = Record { prev: *prev, model: s.model, position: *position, token_in, token_out, state_before, state_after: [0; 32] };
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
        send(out, "provider", last_in, t, [0; 32], &mut prev, &mut position)?;
        last_in = t;
    }
    event(out, &format!("{{\"kind\":\"allowance\",\"spent\":{cap},\"ms\":{}}}", ms()))?;
    SPONSOR.lock().unwrap().1 = false;
    if cap == 0 || cap as usize >= s.reply.len() { return event(out, &format!("{{\"kind\":\"done\",\"ms\":{}}}", ms())); }

    // The handover: the provider's state arrives as bytes under the κ the provider named it by. It is taken only
    // if its bytes hash to that κ; then this device resumes from it.
    let mut arrived = s.state.clone();
    if plant_state { let mid = arrived.len() / 2; arrived[mid] ^= 1; }
    let checked = name(&arrived) == s.state_k;
    event(out, &format!("{{\"kind\":\"state\",\"k\":\"{}\",\"bytes\":{},\"checked\":{checked},\"ms\":{}}}", hex(&s.state_k), arrived.len(), ms()))?;
    if !checked { return event(out, &format!("{{\"kind\":\"error\",\"why\":\"the provider's state does not match its κ; not taken\",\"ms\":{}}}", ms())); }
    let Some(dir) = std::env::var("HUB_QWEN_DIR").ok() else { return Ok(()) };
    if std::fs::write(format!("{dir}/state.bin"), &arrived).is_err() { return event(out, "{\"kind\":\"error\",\"why\":\"could not keep the state\"}"); }
    let mut reply = device(s.device, &format!("/resume/{last_in}"));
    let mut before = s.state_k;
    while (position as usize) < s.reply.len() {
        let Some(next) = reply.as_ref().and_then(|v| v["next"].as_u64()) else {
            let why = reply.as_ref().and_then(|v| v["error"].as_str()).unwrap_or("device not reachable").to_string();
            return event(out, &format!("{{\"kind\":\"error\",\"why\":{}}}", serde_json::Value::String(why)));
        };
        send(out, "device", last_in, next, before, &mut prev, &mut position)?;
        before = [0; 32];
        if next == s.end { break; }
        last_in = next;
        if (position as usize) < s.reply.len() { reply = device(s.device, "/next"); }
    }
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
