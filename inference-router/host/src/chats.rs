//! Chats are buckets: the loopback test of chat on the buckets page.
//! A conversation with the model on this device is answered in the shape OpenAI's chat completions use, and kept in
//! the person's own bucket, `you/chats`: its messages (`<chat>/messages.jsonl`), and after each turn the engine's
//! saved state (`states/<κ>.bin`, named by the BLAKE3 of its bytes, shared by every chat that reaches the same
//! tokens). A turn reuses the longest state that its tokens extend: the conversation the device holds now, or a
//! saved state from the bucket, taken only if its bytes hash to its name. So a chat reopened later, or on another
//! device, continues without reading its history again.
//! The bucket answers the read routes Hugging Face's bucket listing uses, so the page lists it like any other.
//! Hand-written edges, named: sockets and HTTP, BLAKE3, the tokenizer (bridge/tok.py), the chat device and the state
//! saver (bridge/chat_q8.rs, save_q8.rs, over AI engine's generated Quant.Resume crates), the token text table.
//! Test stage: one model, one device, loopback only; the bucket is a folder on this machine.
use crate::wire::{hex, name, Hash};
use std::io::{Read, Write};
use std::net::TcpStream;
use std::sync::{Mutex, OnceLock};
use std::time::{Instant, SystemTime, UNIX_EPOCH};

pub const MODEL: &str = "hologram/qwen3-0.6b";
const END: u64 = 151645;

struct Setup { dir: String, chat: u16, tok: u16, save: String, model: Hash, words: Vec<Vec<u8>> }

fn setup() -> Option<&'static Setup> {
    static S: OnceLock<Option<Setup>> = OnceLock::new();
    S.get_or_init(|| {
        let dir = std::env::var("HUB_QWEN_DIR").ok()?;
        let chat = std::env::var("HUB_CHAT").ok()?.parse().ok()?;
        let tok = std::env::var("HUB_TOK").ok()?.parse().ok()?;
        let save = std::env::var("HUB_SAVE_EXE").ok()?;
        let words = std::fs::read_to_string(format!("{dir}/tokens.txt")).ok()?.lines()
            .map(|l| (0..l.len() / 2).filter_map(|i| u8::from_str_radix(&l[2 * i..2 * i + 2], 16).ok()).collect()).collect();
        let mut file = std::fs::File::open(format!("{dir}/qwen.gguf")).ok()?;
        let model = crate::fill::table_of(&mut file).ok()?.root();
        for d in ["bucket/states", "bucket/chats"] { std::fs::create_dir_all(format!("{dir}/{d}")).ok()?; }
        Some(Setup { dir, chat, tok, save, model, words })
    }).as_ref()
}

/// What the device holds now: the tokens its cache was fed, in order.
static HELD: Mutex<Vec<u64>> = Mutex::new(Vec::new());

fn call(port: u16, method: &str, path: &str, body: &str) -> Option<serde_json::Value> {
    let mut s = TcpStream::connect(("127.0.0.1", port)).ok()?;
    s.write_all(format!("{method} {path} HTTP/1.1\r\nHost: l\r\nContent-Type: application/json\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{body}", body.len()).as_bytes()).ok()?;
    let mut all = String::new();
    s.read_to_string(&mut all).ok()?;
    serde_json::from_str(all.split("\r\n\r\n").nth(1)?).ok()
}

/// The name a state is found by: the model and the tokens it holds. Its bytes are named separately, by their κ.
fn key(model: &Hash, tokens: &[u64]) -> String {
    let mut b = model.to_vec();
    for t in tokens { b.extend_from_slice(&(*t as u32).to_le_bytes()); }
    hex(&name(&b))
}

fn index(s: &Setup) -> Vec<serde_json::Value> {
    std::fs::read_to_string(format!("{}/bucket/states/index.jsonl", s.dir)).unwrap_or_default().lines().filter_map(|l| serde_json::from_str(l).ok()).collect()
}

/// The longest saved state whose tokens these tokens start with, if its bytes still hash to its name.
fn saved_for(s: &Setup, tokens: &[u64], plant: bool) -> (Option<(usize, String)>, Option<String>) {
    let mut best: Option<(usize, String)> = None;
    for e in index(s) {
        let (Some(n), Some(k), Some(file)) = (e["positions"].as_u64(), e["key"].as_str(), e["state"].as_str()) else { continue };
        let n = n as usize;
        if n <= tokens.len() && best.as_ref().map_or(true, |b| n > b.0) && key(&s.model, &tokens[..n]) == k { best = Some((n, file.to_string())); }
    }
    let Some((n, file)) = best else { return (None, None) };
    let path = format!("{}/bucket/states/{file}.bin", s.dir);
    let Ok(mut bytes) = std::fs::read(&path) else { return (None, Some("state missing".into())) };
    if plant { let mid = bytes.len() / 2; bytes[mid] ^= 1; let _ = std::fs::write(&path, &bytes); }
    if hex(&name(&bytes)) != file { return (None, Some(format!("state {}… does not match its κ; not taken", &file[..12]))); }
    (Some((n, file)), None)
}

/// Seconds since 1970 as an ISO 8601 UTC time (days to a civil date, Howard Hinnant's method).
fn iso(secs: u64) -> String {
    let (days, rest) = ((secs / 86400) as i64, secs % 86400);
    let z = days + 719468; let era = z.div_euclid(146097); let doe = z - era * 146097;
    let yoe = (doe - doe / 1460 + doe / 36524 - doe / 146096) / 365; let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
    let mp = (5 * doy + 2) / 153; let d = doy - (153 * mp + 2) / 5 + 1; let m = if mp < 10 { mp + 3 } else { mp - 9 };
    let y = yoe + era * 400 + (m <= 2) as i64;
    format!("{y:04}-{m:02}-{d:02}T{:02}:{:02}:{:02}.000Z", rest / 3600, rest / 60 % 60, rest % 60)
}

fn now() -> u64 { SystemTime::now().duration_since(UNIX_EPOCH).map(|d| d.as_secs()).unwrap_or(0) }

/// POST /v1/chat/completions for this device's model.
pub fn complete(out: &mut TcpStream, body: &[u8]) -> std::io::Result<()> {
    let req: serde_json::Value = serde_json::from_slice(body).unwrap_or_default();
    let stream = req["stream"].as_bool().unwrap_or(false);
    let Some(s) = setup() else { return fail(out, "503 Service Unavailable", "the model on this device is not set up") };
    let messages = req["messages"].clone();
    if !messages.is_array() || messages.as_array().is_some_and(|m| m.is_empty()) { return fail(out, "400 Bad Request", "messages is required"); }
    let max = req["max_tokens"].as_u64().or(req["max_completion_tokens"].as_u64()).unwrap_or(256).clamp(1, 2048) as usize;
    let plant = req["hologram"]["plant_state"].as_bool().unwrap_or(false);
    let first_user = messages.as_array().unwrap().iter().find(|m| m["role"] == "user").map(|m| m.to_string()).unwrap_or_default();
    let chat = req["hologram"]["chat"].as_str().filter(|c| c.len() <= 64 && c.chars().all(|x| x.is_ascii_alphanumeric() || x == '-'))
        .map(String::from).unwrap_or_else(|| hex(&name(first_user.as_bytes()))[..16].to_string());
    let t0 = Instant::now();
    let Some(ids) = call(s.tok, "POST", "/", &serde_json::json!({ "messages": messages }).to_string())
        .and_then(|v| v["ids"].as_array().map(|a| a.iter().filter_map(|x| x.as_u64()).collect::<Vec<u64>>())) else { return fail(out, "503 Service Unavailable", "the tokenizer is not running") };
    let tok_ms = t0.elapsed().as_millis();

    // A streamed answer starts at once, so a turn that waits for the device is seen to be waiting.
    if stream {
        write!(out, "HTTP/1.1 200 OK\r\nContent-Type: text/event-stream\r\nCache-Control: no-store\r\nConnection: close\r\n\r\n: waiting for this device\n\n")?;
        out.flush()?;
    }
    // One device: turns take it one at a time.
    static DEVICE: Mutex<()> = Mutex::new(());
    let waited = Instant::now();
    let _turn = DEVICE.lock().unwrap_or_else(|e| e.into_inner());
    let queue_ms = waited.elapsed().as_millis();
    let mut held = HELD.lock().unwrap_or_else(|e| e.into_inner());
    // Reuse: what the device holds, or a saved state from the bucket, whichever these tokens extend further.
    let fresh = req["hologram"]["no_state"].as_bool().unwrap_or(false);
    let hold = if !fresh && held.len() < ids.len() && ids.starts_with(&held) { held.len() } else { 0 };
    let (saved, refused) = if fresh { (None, None) } else { saved_for(s, &ids[..ids.len() - 1], plant) };
    let load_t = Instant::now();
    let reused = match saved {
        Some((n, file)) if n > hold => match call(s.chat, "GET", &format!("/load/{file}"), "") {
            Some(v) if v["position"].as_u64() == Some(n as u64) => { *held = ids[..n].to_vec(); format!("bucket:{file}") }
            _ => { call(s.chat, "GET", "/begin", ""); held.clear(); "none".into() }
        },
        _ if hold > 0 => "device".into(),
        _ => { call(s.chat, "GET", "/begin", ""); held.clear(); "none".into() }
    };
    let load_ms = load_t.elapsed().as_millis();
    let from = held.len();
    let feed: Vec<String> = ids[from..].iter().map(|t| t.to_string()).collect();
    let fed = call(s.chat, "GET", &format!("/feed/{}", feed.join(",")), "");
    let Some(mut next) = fed.as_ref().and_then(|v| v["next"].as_u64()) else {
        held.clear();
        if stream { write!(out, "data: {}\n\ndata: [DONE]\n\n", serde_json::json!({"error": {"message": "the device did not answer"}}))?; return close(out); }
        return fail(out, "502 Bad Gateway", "the device did not answer");
    };
    *held = ids.clone();
    let first_ms = t0.elapsed().as_millis();

    let id = format!("chatcmpl-{}", &hex(&name(format!("{chat}{}", now()).as_bytes()))[..24]);
    let created = now();
    if stream {
        let head = serde_json::json!({"id": id, "object": "chat.completion.chunk", "created": created, "model": MODEL, "system_fingerprint": null, "choices": [{"index": 0, "delta": {"role": "assistant", "content": ""}, "finish_reason": null}]});
        write!(out, "data: {head}\n\n")?; out.flush()?;
    }
    let (mut text, mut pending, mut tokens, mut finish) = (String::new(), Vec::<u8>::new(), Vec::<u64>::new(), "length");
    let gen_t = Instant::now();
    while tokens.len() < max {
        if next == END { finish = "stop"; break; }
        tokens.push(next);
        pending.extend_from_slice(s.words.get(next as usize).map(|w| w.as_slice()).unwrap_or(b""));
        // Whole characters only: a character may span tokens.
        let cut = match std::str::from_utf8(&pending) { Ok(_) => pending.len(), Err(e) if e.error_len().is_none() => e.valid_up_to(), Err(_) => pending.len() };
        let piece = String::from_utf8_lossy(&pending[..cut]).into_owned();
        pending.drain(..cut);
        if !piece.is_empty() {
            text.push_str(&piece);
            if stream {
                let c = serde_json::json!({"id": id, "object": "chat.completion.chunk", "created": created, "model": MODEL, "system_fingerprint": null, "choices": [{"index": 0, "delta": {"content": piece}, "finish_reason": null}]});
                if write!(out, "data: {c}\n\n").and_then(|_| out.flush()).is_err() { break; }
            }
        }
        if tokens.len() >= max { break; }
        match call(s.chat, "GET", "/next", "").and_then(|v| v["next"].as_u64()) { Some(n) => { held.push(next); next = n; } None => break }
    }
    let gen_ms = gen_t.elapsed().as_millis();
    let all: Vec<u64> = held.clone();
    drop(held);

    // Keep the turn in the bucket: the messages, and the state after them, saved in the background.
    let mut kept = messages.as_array().cloned().unwrap_or_default();
    kept.push(serde_json::json!({"role": "assistant", "content": text}));
    let chat_dir = format!("{}/bucket/chats/{chat}", s.dir);
    let _ = std::fs::create_dir_all(&chat_dir);
    let _ = std::fs::write(format!("{chat_dir}/messages.jsonl"), kept.iter().map(|m| m.to_string() + "\n").collect::<String>());
    let k = key(&s.model, &all);
    let known = index(s).iter().any(|e| e["key"].as_str() == Some(&k));
    if !known && !all.is_empty() { keep_state(s, all.clone(), k.clone(), chat.clone()); }

    let facts = serde_json::json!({"chat": chat, "bucket": "you/chats", "reused": reused, "reused_positions": from, "computed_positions": ids.len() - from,
        "refused": refused, "tokenize_ms": tok_ms, "queue_ms": queue_ms, "load_ms": load_ms, "first_token_ms": first_ms, "generate_ms": gen_ms, "state_key": k});
    let usage = serde_json::json!({"prompt_tokens": ids.len(), "completion_tokens": tokens.len(), "total_tokens": ids.len() + tokens.len()});
    if stream {
        let c = serde_json::json!({"id": id, "object": "chat.completion.chunk", "created": created, "model": MODEL, "system_fingerprint": null, "choices": [{"index": 0, "delta": {}, "finish_reason": finish}], "usage": usage, "hologram": facts});
        write!(out, "data: {c}\n\ndata: [DONE]\n\n")?;
        out.flush()?;
        return close(out);
    }
    let b = serde_json::json!({"id": id, "object": "chat.completion", "created": created, "model": MODEL, "system_fingerprint": null,
        "choices": [{"index": 0, "message": {"role": "assistant", "content": text}, "finish_reason": finish}], "usage": usage, "hologram": facts}).to_string();
    write!(out, "HTTP/1.1 200 OK\r\nContent-Type: application/json\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{b}", b.len())
}

/// The state after `tokens`, written by the same engine's savedAfter, named by its κ, and listed by its key.
fn keep_state(s: &'static Setup, tokens: Vec<u64>, k: String, chat: String) {
    std::thread::spawn(move || {
        static ONE: Mutex<()> = Mutex::new(());
        let _one = ONE.lock().unwrap_or_else(|e| e.into_inner());
        let tmp = format!("{}/bucket/states/{k}.part", s.dir);
        let list: Vec<String> = tokens.iter().map(|t| t.to_string()).collect();
        let t = Instant::now();
        // A few threads only, so saving never slows the conversation being answered.
        let ok = std::process::Command::new(&s.save).env("RAYON_NUM_THREADS", "4").args([&s.dir, &tmp, &hex(&s.model), &list.join(",")]).output().map(|o| o.status.success()).unwrap_or(false);
        let Ok(bytes) = std::fs::read(&tmp).map_err(|_| ()).and_then(|b| if ok { Ok(b) } else { Err(()) }) else { let _ = std::fs::remove_file(&tmp); return };
        let file = hex(&name(&bytes));
        let _ = std::fs::rename(&tmp, format!("{}/bucket/states/{file}.bin", s.dir));
        let line = serde_json::json!({"key": k, "state": file, "positions": tokens.len(), "bytes": bytes.len(), "chat": chat, "save_ms": t.elapsed().as_millis() as u64}).to_string();
        if let Ok(mut f) = std::fs::OpenOptions::new().create(true).append(true).open(format!("{}/bucket/states/index.jsonl", s.dir)) { let _ = writeln!(f, "{line}"); }
        if let Ok(mut f) = std::fs::OpenOptions::new().create(true).append(true).open(format!("{}/bucket/chats/{chat}/turns.jsonl", s.dir)) { let _ = writeln!(f, "{line}"); }
    });
}

/// Close after the last byte: write side first, then whatever the client still sends is read, so the close is
/// a clean end and never a reset that could lose the answer's tail.
fn close(out: &mut TcpStream) -> std::io::Result<()> {
    let _ = out.shutdown(std::net::Shutdown::Write);
    let _ = out.set_read_timeout(Some(std::time::Duration::from_millis(500)));
    let mut sink = [0u8; 1024];
    while matches!(out.read(&mut sink), Ok(n) if n > 0) {}
    Ok(())
}

fn fail(out: &mut TcpStream, status: &str, why: &str) -> std::io::Result<()> {
    let b = serde_json::json!({"error": {"message": why}}).to_string();
    write!(out, "HTTP/1.1 {status}\r\nContent-Type: application/json\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{b}", b.len())
}

/// The bucket's read routes, in the shape Hugging Face's bucket listing answers: GET /api/buckets/you, the tree of
/// you/chats, and a file by path. None of them writes.
pub fn bucket(out: &mut TcpStream, path: &str) -> std::io::Result<bool> {
    let Some(s) = setup() else { return Ok(false) };
    let root = format!("{}/bucket", s.dir);
    let walk = |base: &str| -> Vec<(String, u64)> {
        let mut found = Vec::new();
        let mut stack = vec![base.to_string()];
        while let Some(d) = stack.pop() {
            for e in std::fs::read_dir(&d).into_iter().flatten().flatten() {
                let p = e.path();
                if p.is_dir() { stack.push(p.to_string_lossy().into_owned()); }
                else if !p.to_string_lossy().ends_with(".part") {
                    let rel = p.strip_prefix(&root).map(|r| r.to_string_lossy().replace('\\', "/")).unwrap_or_default();
                    found.push((rel, e.metadata().map(|m| m.len()).unwrap_or(0)));
                }
            }
        }
        found.sort(); found
    };
    let json = |out: &mut TcpStream, b: String| write!(out, "HTTP/1.1 200 OK\r\nContent-Type: application/json\r\nContent-Length: {}\r\nCache-Control: no-store\r\nConnection: close\r\n\r\n{b}", b.len());
    if path.split('?').next() == Some("/api/buckets/you") {
        let files = walk(&root);
        let size: u64 = files.iter().map(|f| f.1).sum();
        let made = std::fs::metadata(&root).and_then(|m| m.created()).ok().and_then(|c| c.duration_since(UNIX_EPOCH).ok()).map(|d| d.as_secs()).unwrap_or(0);
        json(out, serde_json::json!([{"id": "you/chats", "author": "you", "private": true, "createdAt": iso(made), "size": size, "totalFiles": files.len(), "repoType": "bucket", "kept": "this device"}]).to_string())?;
        return Ok(true);
    }
    let (route, query) = path.split_once('?').unwrap_or((path, ""));
    if let Some(rest) = route.strip_prefix("/api/buckets/you/chats/tree") {
        // Hugging Face's form: /tree[/<path>]?recursive=…; this page's own: /tree/main[/<path>] (always recursive).
        let (rest, recursive) = match rest.strip_prefix("/main") { Some(r) => (r, true), None => (rest, query.contains("recursive=true") || query.contains("recursive=True")) };
        let prefix = crate::serve::decode(rest.trim_start_matches('/'));
        let prefix = if prefix.is_empty() || prefix.ends_with('/') { prefix } else { prefix + "/" };
        let mut dirs = std::collections::BTreeSet::new();
        let mut list = Vec::new();
        for (p, n) in walk(&root).into_iter().filter(|(p, _)| p.starts_with(&prefix)) {
            let below = &p[prefix.len()..];
            match below.split_once('/') {
                Some((d, _)) if !recursive => { if dirs.insert(d.to_string()) { list.push(serde_json::json!({"type": "directory", "path": format!("{prefix}{d}")})); } }
                // No Xet hash: this bucket is not kept in Xet, and no other hash is passed off as one.
                _ => list.push(serde_json::json!({"type": "file", "path": p, "size": n, "xetHash": ""})),
            }
        }
        json(out, serde_json::Value::Array(list).to_string())?;
        return Ok(true);
    }
    if let Some(rest) = path.strip_prefix("/buckets/you/chats/resolve/main/") {
        let rel = crate::serve::decode(rest);
        if rel.split('/').any(|p| p.is_empty() || p == "." || p == "..") { return Ok(false); }
        let Ok(b) = std::fs::read(format!("{root}/{rel}")) else { return Ok(false) };
        write!(out, "HTTP/1.1 200 OK\r\nContent-Type: application/octet-stream\r\nContent-Length: {}\r\nCache-Control: no-store\r\nConnection: close\r\n\r\n", b.len())?;
        out.write_all(&b)?;
        return Ok(true);
    }
    Ok(false)
}

/// The device's held conversation is forgotten, as if this were another device: the next turn must come from the bucket.
pub fn forget() -> String {
    HELD.lock().unwrap_or_else(|e| e.into_inner()).clear();
    if let Some(s) = setup() { call(s.chat, "GET", "/begin", ""); }
    "{\"forgotten\":true}".into()
}

pub fn page() -> &'static str { include_str!("buckets.html") }
