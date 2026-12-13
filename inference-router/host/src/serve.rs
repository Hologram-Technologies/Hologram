//! The endpoint of the loopback test, taking requests in the shape OpenRouter's API uses.
//! Which operation a request is, whether it is taken, where it may be computed and every byte of every body
//! come from exported models (Surface, Wire, LocalTools, the local word and the router's own).
//! This file reads the request, asks the models, and moves bytes.
use crate::hub_local;
use crate::provider::Provider;
use crate::route::{run_with, Request};
use crate::wire::LABELS;
use std::io::{BufRead, BufReader, Read, Write};
use std::net::{SocketAddr, TcpListener, TcpStream};
use std::collections::BTreeMap;
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{Arc, Mutex, OnceLock};
use std::time::{Duration, SystemTime, UNIX_EPOCH};

fn say(input: &[u8]) -> Vec<u8> {
    uor_wire_say::run(uor_wire_say::Bytes::lit(input)).map(|b| b.octets().to_vec()).unwrap_or_default()
}
fn tool(input: &[u8]) -> Vec<u8> {
    uor_local_tool::run(uor_local_tool::Bytes::lit(input)).map(|b| b.octets().to_vec()).unwrap_or_default()
}
fn label_code(label: &str) -> u8 { LABELS.iter().position(|l| *l == label).unwrap_or(255) as u8 }

/// What the endpoint has answered since it started, for the watch page. Test instrument only.
#[derive(Default)]
pub struct Stats { total: AtomicU64, in_flight: AtomicU64, kind: Mutex<BTreeMap<&'static str, u64>>, status: Mutex<BTreeMap<u16, u64>> }
static STATS: OnceLock<Stats> = OnceLock::new();
fn stats() -> &'static Stats { STATS.get_or_init(Stats::default) }
fn count(kind: &'static str, status: u16) {
    let s = stats();
    s.total.fetch_add(1, Ordering::Relaxed);
    *s.kind.lock().unwrap().entry(kind).or_insert(0) += 1;
    *s.status.lock().unwrap().entry(status).or_insert(0) += 1;
}
fn stats_json() -> String {
    let s = stats();
    let map = |m: Vec<(String, u64)>| m.iter().map(|(k, v)| format!("\"{k}\":{v}")).collect::<Vec<_>>().join(",");
    format!("{{\"total\":{},\"in_flight\":{},\"kind\":{{{}}},\"status\":{{{}}}}}", s.total.load(Ordering::Relaxed), s.in_flight.load(Ordering::Relaxed),
        map(s.kind.lock().unwrap().iter().map(|(k, v)| (k.to_string(), *v)).collect()), map(s.status.lock().unwrap().iter().map(|(k, v)| (k.to_string(), *v)).collect()))
}

/// A program on the person's own machine: its port, the model's code for its base path, and where a prompt sent to it stays.
#[derive(Clone, Copy, Debug)]
pub struct Tool { pub port: u16, pub base: u8, pub stays: u8 }

/// What the endpoint serves from: the providers, any programs the person added, and whether the model's own table is tried.
pub struct Setup { pub providers: Vec<Provider>, pub added: Vec<Tool>, pub table: bool }

/// The LocalTools model's rows, read until it says there are no more.
pub fn table() -> Vec<(Tool, String)> {
    (0u8..=254).map(|i| tool(&[0, i])).take_while(|r| r.len() >= 5)
        .map(|r| (Tool { port: u16::from_be_bytes([r[0], r[1]]), base: r[2], stays: r[3] }, String::from_utf8_lossy(&r[5..]).into_owned())).collect()
}

fn local(port: u16) -> Option<TcpStream> {
    let s = TcpStream::connect_timeout(&SocketAddr::from(([127, 0, 0, 1], port)), Duration::from_millis(300)).ok()?;
    s.set_read_timeout(Some(Duration::from_secs(120))).ok()?;
    Some(s)
}

/// The ids in a program's model list, or None when what answered is not a model list (any other server may hold the port).
fn models_of(t: Tool) -> Option<Vec<String>> {
    // What a program answered is kept for three seconds, and a program that did not answer is asked again only after
    // twenty, so a request does not wait on every program that is not running.
    static SEEN: Mutex<BTreeMap<(u16, u8), (std::time::Instant, Option<Vec<String>>)>> = Mutex::new(BTreeMap::new());
    if let Some((at, list)) = SEEN.lock().unwrap().get(&(t.port, t.base)) { if at.elapsed() < Duration::from_secs(if list.is_some() { 3 } else { 20 }) { return list.clone(); } }
    let list = models_now(t);
    SEEN.lock().unwrap().insert((t.port, t.base), (std::time::Instant::now(), list.clone()));
    list
}

fn models_now(t: Tool) -> Option<Vec<String>> {
    let mut s = local(t.port)?;
    s.set_read_timeout(Some(Duration::from_secs(2))).ok()?;
    let path = String::from_utf8(tool(&[1, t.base, 0])).ok()?;
    write!(s, "GET {path} HTTP/1.1\r\nHost: 127.0.0.1:{}\r\nAccept: application/json\r\nConnection: close\r\n\r\n", t.port).ok()?;
    let mut all = Vec::new();
    s.read_to_end(&mut all).ok()?;
    let split = all.windows(4).position(|w| w == b"\r\n\r\n")?;
    if !all.starts_with(b"HTTP/1.1 200") && !all.starts_with(b"HTTP/1.0 200") { return None; }
    let chunked = String::from_utf8_lossy(&all[..split]).to_ascii_lowercase().contains("transfer-encoding: chunked");
    let body = if chunked { unchunk(&all[split + 4..])? } else { all[split + 4..].to_vec() };
    let list: serde_json::Value = serde_json::from_slice(&body).ok()?;
    list.get("data")?.as_array()?.iter().map(|m| m.get("id")?.as_str().map(str::to_string)).collect()
}

/// The bytes of a reply sent in chunks, each led by its length in hex.
pub fn unchunk(mut rest: &[u8]) -> Option<Vec<u8>> {
    let mut out = Vec::new();
    loop {
        let end = rest.windows(2).position(|w| w == b"\r\n")?;
        let size = usize::from_str_radix(std::str::from_utf8(&rest[..end]).ok()?.split(';').next()?.trim(), 16).ok()?;
        if size == 0 { return Some(out); }
        out.extend_from_slice(rest.get(end + 2..end + 2 + size)?);
        rest = rest.get(end + 4 + size..)?;
    }
}

/// The programs to ask: those the person added, then the model's own table.
fn tools_of(setup: &Setup) -> Vec<Tool> {
    setup.added.iter().copied().chain(if setup.table { table().into_iter().map(|(t, _)| t).collect() } else { vec![] }).collect()
}

/// The same programs with the names the page shows: the table's own, or "Added program" for one the person added.
fn named_tools(setup: &Setup) -> Vec<(Tool, String)> {
    setup.added.iter().map(|t| (*t, "Added program".to_string())).chain(if setup.table { table() } else { vec![] }).collect()
}

/// The local word's answer for one program and one request.
fn local_used(t: Tool, answers: &str, private: bool, served: bool) -> bool {
    let facts = format!("{answers} chat {} {} {}", ["device", "own", "shared"].get(t.stays as usize).unwrap_or(&"shared"),
                        if private { "private" } else { "open" }, if served { "served" } else { "absent" });
    hub_local(&facts).as_deref() == Some("use")
}

/// Asks the local word about each program in turn; the first it says to use gets the request, passed through unchanged.
fn try_local(stream: &mut TcpStream, setup: &Setup, what: u8, model: Option<&str>, private: bool, only: &[String], body: &[u8]) -> std::io::Result<bool> {
    let tools = named_tools(setup);
    probe_all(&tools);
    for (t, name) in tools {
        if !only.is_empty() && !only.iter().any(|o| o.eq_ignore_ascii_case(&name)) { continue; }
        let list = models_of(t);
        let answers = if list.is_some() { "yes" } else { "silent" };
        let served = match (&list, model) { (Some(l), Some(m)) => l.iter().any(|id| id == m), (Some(l), None) => !l.is_empty(), _ => false };
        if !local_used(t, answers, private, served) { continue; }
        let Some(mut up) = local(t.port) else { continue };
        let path = String::from_utf8(tool(&[1, t.base, what])).unwrap_or_default();
        write!(up, "POST {path} HTTP/1.1\r\nHost: 127.0.0.1:{}\r\nContent-Type: application/json\r\nContent-Length: {}\r\nConnection: close\r\n\r\n", t.port, body.len())?;
        up.write_all(body)?;
        // What the program answers is passed on as it is. It is not checked, and this endpoint adds no label to it.
        let mut up = BufReader::new(up);
        let mut status = String::new();
        up.read_line(&mut status)?;
        LAST.with(|l| l.set(status.split_whitespace().nth(1).and_then(|s| s.parse().ok()).unwrap_or(0)));
        // One header is added so a page in a browser may read the reply; the rest is the program's own.
        stream.write_all(status.as_bytes())?;
        write!(stream, "{}Access-Control-Expose-Headers: X-Holohub-Provider\r\nX-Holohub-Provider: {name}\r\n", cors_lines())?;
        std::io::copy(&mut up, stream)?;
        return Ok(true);
    }
    Ok(false)
}

thread_local! { static LAST: std::cell::Cell<u16> = const { std::cell::Cell::new(0) }; }
thread_local! { static CORS: std::cell::RefCell<String> = const { std::cell::RefCell::new(String::new()) }; }
static PORT: OnceLock<u16> = OnceLock::new();

/// The cross-origin lines for this answer: none for an app or this endpoint's own pages, the one origin otherwise.
/// Never "*": only a site the person allowed, or one asking to be allowed, may read an answer.
pub fn cors_lines() -> String {
    CORS.with(|c| { let o = c.borrow(); if o.is_empty() { String::new() } else { format!("Access-Control-Allow-Origin: {o}\r\nVary: Origin\r\n") } })
}

pub fn decode(s: &str) -> String {
    let b = s.as_bytes();
    let mut out = Vec::new();
    let mut i = 0;
    while i < b.len() {
        if b[i] == b'%' && i + 3 <= b.len() {
            if let Ok(v) = u8::from_str_radix(&s[i + 1..i + 3], 16) { out.push(v); i += 3; continue; }
        }
        out.push(b[i]);
        i += 1;
    }
    String::from_utf8_lossy(&out).into_owned()
}

/// Asks every program on this machine at the same time, so no request waits on them one after another.
fn probe_all(tools: &[(Tool, String)]) {
    std::thread::scope(|s| { for (t, _) in tools { let t = *t; s.spawn(move || { let _ = models_of(t); }); } });
}

fn head(stream: &mut TcpStream, status: &str, kind: &str, length: Option<usize>) -> std::io::Result<()> {
    let length = length.map(|n| format!("Content-Length: {n}\r\n")).unwrap_or_default();
    write!(stream, "HTTP/1.1 {status}\r\nContent-Type: {kind}\r\n{length}{}X-Holohub-Contract: 1\r\nConnection: close\r\n\r\n", cors_lines())
}

fn whole(stream: &mut TcpStream, status: &str, body: &[u8]) -> std::io::Result<()> {
    LAST.with(|l| l.set(status[..3].parse().unwrap_or(0)));
    head(stream, status, "application/json", Some(body.len()))?;
    stream.write_all(body)
}

const WATCH: &str = include_str!("watch.html");
const PLAY: &str = include_str!("play.html");
const HUB: &str = include_str!("hub.html");
const STATUS: [&str; 8] = ["400 Bad Request", "400 Bad Request", "404 Not Found", "404 Not Found", "501 Not Implemented", "502 Bad Gateway", "503 Service Unavailable", "405 Method Not Allowed"];
/// A JSON answer with a status the Keys model or the key routes give as a number.
fn coded(stream: &mut TcpStream, code: u16, body: &[u8]) -> std::io::Result<()> {
    let status = match code { 200 => "200 OK", 201 => "201 Created", 400 => "400 Bad Request", 401 => "401 Unauthorized", 402 => "402 Payment Required", 403 => "403 Forbidden", 404 => "404 Not Found", _ => "500 Internal Server Error" };
    whole(stream, status, body)
}

fn refuse(stream: &mut TcpStream, code: u8) -> std::io::Result<()> { whole(stream, STATUS[code as usize % 8], &say(&[3, code])) }

fn answer(stream: TcpStream, setup: &Setup) -> std::io::Result<()> {
    let s = stats();
    s.in_flight.fetch_add(1, Ordering::Relaxed);
    LAST.with(|l| l.set(0));
    let mut kind = "other";
    let out = answer_one(stream, setup, &mut kind);
    s.in_flight.fetch_sub(1, Ordering::Relaxed);
    let status = LAST.with(|l| l.get());
    if status != 0 { count(kind, status); }
    out
}

/// The models this address answers for: this device's own and every model a program on this machine has, each once
/// (alphabetical), then every model a provider lists that is not among them.
fn model_ids(setup: &Setup) -> (Vec<String>, Vec<String>) {
    probe_all(&named_tools(setup));
    let mut ids: Vec<String> = tools_of(setup).into_iter().filter_map(models_of).flatten()
        .filter(|id| id != "stand-in" && !id.is_empty() && id.len() < 200 && id.bytes().all(|b| b.is_ascii_alphanumeric() || b"._:/-@".contains(&b))).collect();
    if std::env::var("HUB_CHAT").is_ok() { ids.push(crate::chats::MODEL.to_string()); }
    ids.sort();
    ids.dedup();
    let listed = crate::compute::listed().into_iter().filter(|id| !ids.iter().any(|o| o.eq_ignore_ascii_case(id))).collect();
    (ids, listed)
}

/// The Compute page, every byte from the Page model: its frame, the count, and one card for each model.
fn compute_page(setup: &Setup) -> Vec<u8> {
    let view = |b: &[u8]| uor_page_view::run(uor_page_view::Bytes::lit(b)).map(|o| o.octets().to_vec()).unwrap_or_default();
    let (ids, listed) = model_ids(setup);
    let mut cards: Vec<(u8, &String)> = ids.iter().map(|id| (if id == crate::chats::MODEL { 0 } else { 1 }, id)).collect();
    cards.sort_by_key(|(k, _)| *k);
    cards.extend(listed.iter().map(|id| (2u8, id)));
    let count = cards.len().min(65535);
    let mut out = view(&[0]);
    out.extend(view(&[1, (count >> 8) as u8, count as u8]));
    for (k, id) in &cards { out.extend(view(&[&[2, *k][..], id.as_bytes()].concat())); }
    out.extend(view(&[3]));
    out
}

fn answer_one(mut stream: TcpStream, setup: &Setup, kind: &mut &'static str) -> std::io::Result<()> {
    stream.set_read_timeout(Some(Duration::from_secs(30)))?;
    let mut reader = BufReader::new(stream.try_clone()?);
    let mut first = String::new();
    reader.read_line(&mut first)?;
    let (mut length, mut bearer, mut origin, mut private_network, mut yes) = (0usize, None::<String>, None::<String>, false, false);
    loop {
        let mut line = String::new();
        if reader.read_line(&mut line)? == 0 || line.trim().is_empty() { break; }
        if let Some((name, value)) = line.split_once(':') {
            if name.eq_ignore_ascii_case("content-length") { length = value.trim().parse().unwrap_or(0); }
            if name.eq_ignore_ascii_case("authorization") { bearer = value.trim().strip_prefix("Bearer ").map(str::to_string); }
            if name.eq_ignore_ascii_case("origin") { origin = Some(value.trim().to_string()); }
            if name.eq_ignore_ascii_case("access-control-request-private-network") { private_network = true; }
            // The person said yes to this spend, in the app that asked them (Q's compute.run always asks).
            if name.eq_ignore_ascii_case("x-holohub-yes") { yes = value.trim() == "1"; }
        }
    }
    if length > 1 << 20 { return refuse(&mut stream, 1); }
    let mut body = vec![0u8; length];
    reader.read_exact(&mut body)?;
    let mut parts = first.split_whitespace();
    let method = ["", "GET", "POST", "PUT", "PATCH", "DELETE"].iter().position(|m| Some(*m) == parts.clone().next()).unwrap_or(0) as u8;
    let path = parts.nth(1).unwrap_or("").split('?').next().unwrap_or("");
    // Who is asking. An app sends no Origin; this endpoint's own pages send its own; any other is a web site, which
    // may only ask to be paired, read the contract version, and, once the person allowed it, use the device.
    CORS.with(|c| c.borrow_mut().clear());
    let port = PORT.get().copied().unwrap_or(0);
    let site = origin.clone().filter(|o| *o != format!("http://127.0.0.1:{port}") && *o != format!("http://localhost:{port}") && o != "null");
    let open_path = path == "/hub/v1" || path.starts_with("/hub/v1/pair");
    let loopback = |o: &str| o.starts_with("http://127.0.0.1:") || o.starts_with("http://localhost:");
    // The answer is the rules app's (siteRule); with no answer from it, a site gets nothing.
    let allowed_site = site.as_deref().is_some_and(|o| {
        let granted = crate::hub::granted(o, if first.starts_with("OPTIONS ") { None } else { Some(bearer.as_deref().unwrap_or("")) });
        let facts = format!("s1{}{}{}{}", crate::hub::fine_origin(o) as u8, open_path as u8, granted as u8, (path.starts_with("/__test/rule/") && loopback(o)) as u8);
        crate::fill::rule(&facts).as_deref() == Some("answer")
    });
    if let (Some(o), true) = (site.as_deref(), allowed_site) { CORS.with(|c| *c.borrow_mut() = o.to_string()); }
    if site.is_some() && !allowed_site {
        *kind = "site refused";
        LAST.with(|l| l.set(403));
        let b = b"{\"error\":{\"message\":\"This site has not been allowed to use this device.\"}}";
        // The refusal itself is readable by that site, so its page can say so and ask again; it holds nothing else.
        let to = site.as_deref().filter(|o| crate::hub::fine_origin(o)).map(|o| format!("Access-Control-Allow-Origin: {o}\r\n")).unwrap_or_default();
        return write!(stream, "HTTP/1.1 403 Forbidden\r\nContent-Type: application/json\r\nContent-Length: {}\r\n{to}Vary: Origin\r\nConnection: close\r\n\r\n", b.len()).and_then(|_| stream.write_all(b));
    }
    if first.starts_with("OPTIONS ") {
        *kind = "preflight";
        LAST.with(|l| l.set(204));
        // Chrome asks before a public page reaches this machine; the answer is yes only for an allowed site.
        let network = if private_network && site.is_some() { "Access-Control-Allow-Private-Network: true\r\n" } else { "" };
        return write!(stream, "HTTP/1.1 204 No Content\r\n{}{network}Access-Control-Allow-Methods: GET, POST, OPTIONS\r\nAccess-Control-Allow-Headers: authorization, content-type\r\nAccess-Control-Max-Age: 600\r\nContent-Length: 0\r\nConnection: close\r\n\r\n", cors_lines());
    }
    let keyed = bearer.as_deref() == Some(crate::hub::device_key()) || site.as_deref().is_some_and(|o| crate::hub::granted(o, Some(bearer.as_deref().unwrap_or(""))));
    // The device's own window: only this endpoint's own pages and apps on this machine, with the device key.
    let own_window = site.is_none() && bearer.as_deref() == Some(crate::hub::device_key());
    if method == 1 && path == "/hub/v1/catalogue" {
        let b = crate::hub::catalogue_json();
        head(&mut stream, "200 OK", "application/json", Some(b.len()))?;
        return stream.write_all(b.as_bytes());
    }
    if method == 1 && path == "/hub/v1" {
        let b = "{\"contract\":1,\"paths\":[\"/hub/v1/pair\",\"/hub/v1/providers/<private>/<model>\",\"/hub/v1/models\",\"/hub/v1/catalogue\",\"/v1/models\",\"/v1/chat/completions\"]}";
        head(&mut stream, "200 OK", "application/json", Some(b.len()))?;
        return stream.write_all(b.as_bytes());
    }
    if method == 2 && path == "/hub/v1/pair" {
        let b = crate::hub::pair_start(site.as_deref().unwrap_or("app"));
        head(&mut stream, "200 OK", "application/json", Some(b.len()))?;
        return stream.write_all(b.as_bytes());
    }
    if let Some(id) = path.strip_prefix("/hub/v1/pair/") {
        let b = crate::hub::pair_state(id, site.as_deref().unwrap_or("app")).unwrap_or_else(|| "{\"state\":\"unknown\"}".to_string());
        head(&mut stream, "200 OK", "application/json", Some(b.len()))?;
        return stream.write_all(b.as_bytes());
    }
    if path == "/__test/sites" || path.starts_with("/__test/sites/") || path == "/__test/gateway" || path == "/__test/gateway/remove" {
        if !own_window { return refuse(&mut stream, 7); }
        let v: serde_json::Value = serde_json::from_slice(&body).unwrap_or_default();
        let b = match path {
            "/__test/sites" => crate::hub::sites(),
            "/__test/gateway" => format!("{{\"added\":{}}}", crate::hub::add(v["name"].as_str().unwrap_or(""), v["address"].as_str().unwrap_or(""), v["key"].as_str().unwrap_or(""))),
            "/__test/gateway/remove" => format!("{{\"removed\":{}}}", crate::hub::remove(v["name"].as_str().unwrap_or(""))),
            _ => {
                let done = if let Some(id) = path.strip_prefix("/__test/sites/allow/") { crate::hub::decide(id, true) }
                    else if let Some(id) = path.strip_prefix("/__test/sites/refuse/") { crate::hub::decide(id, false) }
                    else if path == "/__test/sites/revoke" { crate::hub::revoke(v["origin"].as_str().unwrap_or("")) } else { false };
                format!("{{\"done\":{done}}}")
            }
        };
        head(&mut stream, "200 OK", "application/json", Some(b.len()))?;
        return stream.write_all(b.as_bytes());
    }
    // Not part of the API: the watch page and its counters, and a browser's question before it sends JSON.
    if method == 1 && path == "/__test" { LAST.with(|l| l.set(0)); head(&mut stream, "200 OK", "text/html; charset=utf-8", Some(WATCH.len()))?; return stream.write_all(WATCH.as_bytes()); }
    if method == 1 && path == "/__test/stats" { let b = stats_json(); head(&mut stream, "200 OK", "application/json", Some(b.len()))?; return stream.write_all(b.as_bytes()); }
    if method == 1 && path == "/__test/play" { head(&mut stream, "200 OK", "text/html; charset=utf-8", Some(PLAY.len()))?; return stream.write_all(PLAY.as_bytes()); }
    if method == 1 && path == "/__test/stream" { let p = crate::onebutton::page(); head(&mut stream, "200 OK", "text/html; charset=utf-8", Some(p.len()))?; return stream.write_all(p.as_bytes()); }
    if method == 1 && path.starts_with("/__test/stream/run") {
        let plant = first.split_whitespace().nth(1).and_then(|u| u.split("plant=").nth(1)).and_then(|n| n.split(&['&', ' '][..]).next()?.parse().ok());
        let plant_state = first.contains("plant=state");
        return crate::onebutton::run(&mut stream, plant, plant_state);
    }
    if method == 1 && path.starts_with("/__test/pc/") && crate::onebutton::module(&mut stream, &path["/__test/pc/".len()..])? { return Ok(()); }
    // Chats are buckets (chats.rs): this device's model in the chat-completions shape, and the person's chats bucket.
    if method == 2 && (path == "/v1/chat/completions" || path == "/api/v1/chat/completions") && site.is_none()
        && serde_json::from_slice::<serde_json::Value>(&body).ok().is_some_and(|v| v["model"] == crate::chats::MODEL) {
        *kind = "chat on this device";
        // A HoloHub key is held to the hubKey word here too: this device is free, but only for a live key.
        if crate::keys::names_key(bearer.as_deref()) {
            if let Some((code, b)) = crate::keys::refusal(&crate::keys::decide(bearer.as_deref(), "device", false, "none")) { return coded(&mut stream, code, &b); }
        }
        LAST.with(|l| l.set(200));
        return crate::chats::complete(&mut stream, &body);
    }
    if method == 1 && site.is_none() && (path.starts_with("/api/buckets/you") || path.starts_with("/buckets/you/chats/")) && crate::chats::bucket(&mut stream, first.split_whitespace().nth(1).unwrap_or(path))? { return Ok(()); }
    if method == 1 && path == "/__test/compute" { let p = compute_page(setup); head(&mut stream, "200 OK", "text/html; charset=utf-8", Some(p.len()))?; return stream.write_all(&p); }
    if method == 1 && path == "/__test/buckets" { let p = crate::chats::page(); head(&mut stream, "200 OK", "text/html; charset=utf-8", Some(p.len()))?; return stream.write_all(p.as_bytes()); }
    if method == 2 && path == "/__test/forget" && site.is_none() { let b = crate::chats::forget(); head(&mut stream, "200 OK", "application/json", Some(b.len()))?; return stream.write_all(b.as_bytes()); }
    if method == 1 && path == "/__test/hub" { head(&mut stream, "200 OK", "text/html; charset=utf-8", Some(HUB.len()))?; return stream.write_all(HUB.as_bytes()); }
    if method == 1 && path == "/__test/device" {
        if site.is_some() { return refuse(&mut stream, 7); }
        // No cross-origin header here: only this endpoint's own page may read the device's key.
        let b = format!("{{\"key\":\"{}\"}}", crate::hub::device_key());
        return write!(stream, "HTTP/1.1 200 OK\r\nContent-Type: application/json\r\nContent-Length: {}\r\nCache-Control: no-store\r\nConnection: close\r\n\r\n{b}", b.len());
    }
    if let Some(rest) = path.strip_prefix("/hub/v1/providers/").or_else(|| path.strip_prefix("/__test/providers/")) {
        let (private, model) = rest.split_once('/').map(|(p, m)| (p == "1", m)).unwrap_or((false, rest));
        let model = &decode(model);
        let tools = named_tools(setup);
        probe_all(&tools);
        let devices: Vec<(String, Option<Vec<String>>, bool)> = tools.into_iter().map(|(t, name)| {
            let list = models_of(t);
            let served = list.as_ref().is_some_and(|l| l.iter().any(|m| m == model));
            let used = local_used(t, if list.is_some() { "yes" } else { "silent" }, private, served);
            (name, list, used)
        }).filter(|(_, list, _)| list.is_some()).collect();
        let b = crate::hub::rows(&devices, model, private, keyed);
        head(&mut stream, "200 OK", "application/json", Some(b.len()))?;
        return stream.write_all(b.as_bytes());
    }
    if method == 1 && (path == "/hub/v1/models" || path == "/__test/models") {
        // The models of the providers the person added, for the page's list; shown only with the device's key.
        let b = if keyed { crate::hub::listed() } else { "[]".to_string() };
        head(&mut stream, "200 OK", "application/json", Some(b.len()))?;
        return stream.write_all(b.as_bytes());
    }
    if let Some(rest) = path.strip_prefix("/__test/fill/") {
        let mut p = rest.split('/');
        let fill = match p.next() {
            Some("start") => { let model = p.next().unwrap_or(""); let rate = p.next().and_then(|r| r.parse().ok()).unwrap_or(12); let port = stream.local_addr()?.port(); crate::fill::start(model, rate, port) }
            _ => crate::fill::current(),
        };
        let b = fill.map(|f| f.json()).unwrap_or_else(|| "{}".to_string());
        head(&mut stream, "200 OK", "application/json", Some(b.len()))?;
        return stream.write_all(b.as_bytes());
    }
    if let Some(question) = path.strip_prefix("/__test/rule/") {
        let ok = question.len() <= 8 && question.chars().all(|c| c.is_ascii_alphanumeric());
        let b = match if ok { crate::fill::rule(question) } else { None } { Some(a) => format!("{{\"answer\":\"{a}\"}}"), None => "{}".to_string() };
        head(&mut stream, "200 OK", "application/json", Some(b.len()))?;
        return stream.write_all(b.as_bytes());
    }
    if let Some(rest) = path.strip_prefix("/__test/source/") {
        let mut p = rest.split('/').map(|n| n.parse::<usize>().ok());
        return match (crate::fill::current(), p.next().flatten(), p.next().flatten()) {
            (Some(f), Some(source), Some(range)) if source < crate::fill::SOURCES => f.serve(source, range, &mut stream),
            _ => stream.write_all(b"HTTP/1.1 404 Not Found\r\nContent-Length: 0\r\nConnection: close\r\n\r\n"),
        };
    }
    let operation = uor_surface_route::run(uor_surface_route::Bytes::lit(&[&[method][..], path.as_bytes()].concat())).ok().and_then(|b| b.octets().first().copied());
    // The facts the models decide on. Reading them out of the JSON is this file's; deciding is theirs.
    let json: Option<serde_json::Value> = serde_json::from_slice(&body).ok().filter(|v: &serde_json::Value| v.is_object());
    let field = |name: &str| json.as_ref().and_then(|v| v.get(name));
    let model = field("model").and_then(|m| m.as_str());
    let private = field("provider").and_then(|p| p.get("data_collection")).and_then(|d| d.as_str()) == Some("deny");
    // The person's own filter, in the field OpenRouter's API uses for it: only these providers, by name.
    let only: Vec<String> = field("provider").and_then(|p| p.get("only")).and_then(|o| o.as_array()).map(|a| a.iter().filter_map(|n| n.as_str().map(str::to_string)).collect()).unwrap_or_default();
    *kind = match operation { Some(1) => "chat", Some(2) => "models", Some(3) => "not offered", Some(5) => "messages", Some(6) => "responses", Some(7) => "embeddings", Some(8..=11) => "catalogue", Some(12..=13) => "keys", _ => "other" };
    // A HoloHub key: one key for every provider. Who pays, or why not, is the hubKey word's answer.
    let holo = crate::keys::names_key(bearer.as_deref());
    if holo && matches!(operation, Some(1) | Some(5..=7) | Some(10) | Some(11)) {
        if let Some((code, b)) = crate::keys::refusal(&crate::keys::decide(bearer.as_deref(), "device", false, "none")) { return coded(&mut stream, code, &b); }
    }
    // Keys are made and changed only from this machine: an app here or this endpoint's own pages, never another site.
    if matches!(operation, Some(12) | Some(13)) && site.is_some() { return coded(&mut stream, 403, b"{\"error\":{\"code\":403,\"message\":\"Keys are made only on this device.\"}}"); }
    let keyed = keyed || (holo && crate::keys::decide(bearer.as_deref(), "provider", true, "none") == "own");
    match operation {
        Some(1) => {}
        // Messages, responses and embeddings are served only by a program on this machine that has the model.
        Some(kind @ 5..=7) => {
            if json.is_none() { return refuse(&mut stream, 1); }
            if try_local(&mut stream, setup, kind - 3, model, private, &only, &body)? { return Ok(()); }
            return refuse(&mut stream, 2);
        }
        Some(2) => {
            let (ids, listed) = model_ids(setup);
            let total = (ids.len() + listed.len()).min(9998);
            let entries: Vec<u8> = ids.iter().map(|id| (8u8, id)).chain(listed.iter().map(|id| (16u8, id))).take(total)
                .flat_map(|(k, id)| say(&[&[k][..], id.as_bytes()].concat())).collect();
            return whole(&mut stream, "200 OK", &say(&[&[9, (total >> 8) as u8, total as u8][..], &entries].concat()));
        }
        Some(8) => {
            let inner = path.trim_start_matches("/api").trim_start_matches("/v1/models/");
            let model = inner.strip_suffix("/endpoints").unwrap_or(inner);
            return match crate::compute::endpoints(model, say) { Some(b) => whole(&mut stream, "200 OK", &b), None => refuse(&mut stream, 2) };
        }
        Some(9) => return whole(&mut stream, "200 OK", &crate::compute::providers(say)),
        Some(10) if holo => return match crate::keys::current(bearer.as_deref()) { Some(b) => coded(&mut stream, 200, &b), None => refuse(&mut stream, 3) },
        Some(11) if holo => return coded(&mut stream, 200, &crate::keys::credits()),
        Some(10) => return whole(&mut stream, "200 OK", &say(&[14])),
        Some(11) => return whole(&mut stream, "200 OK", &say(&[15])),
        Some(12) if method == 1 => return coded(&mut stream, 200, &crate::keys::list()),
        Some(12) => {
            let bad = |m: &str| format!("{{\"error\":{{\"code\":400,\"message\":\"{m}\"}}}}").into_bytes();
            let Some(v) = json.as_ref() else { return coded(&mut stream, 400, &bad("the body is not a JSON object")) };
            return match crate::keys::create(v) {
                Ok((text, object)) => coded(&mut stream, 201, &[b"{\"data\":".to_vec(), object, format!(",\"key\":\"{text}\"}}").into_bytes()].concat()),
                Err(m) => coded(&mut stream, 400, &bad(m)),
            };
        }
        Some(13) => {
            let hash = path.rsplit('/').next().unwrap_or("");
            let missing = b"{\"error\":{\"code\":404,\"message\":\"no such key\"}}";
            return match method {
                1 => match crate::keys::one(hash) { Some(b) => coded(&mut stream, 200, &b), None => coded(&mut stream, 404, missing) },
                5 => if crate::keys::delete(hash) { coded(&mut stream, 200, b"{\"deleted\":true,\"propagation_seconds\":0}") } else { coded(&mut stream, 404, missing) },
                _ => match json.as_ref().map(|v| crate::keys::update(hash, v)) {
                    None => coded(&mut stream, 400, b"{\"error\":{\"code\":400,\"message\":\"the body is not a JSON object\"}}"),
                    Some(Err(m)) => coded(&mut stream, 400, format!("{{\"error\":{{\"code\":400,\"message\":\"{m}\"}}}}").as_bytes()),
                    Some(Ok(None)) => coded(&mut stream, 404, missing),
                    Some(Ok(Some(b))) => coded(&mut stream, 200, &b),
                },
            };
        }
        Some(3) => return refuse(&mut stream, 4),
        Some(4) => return refuse(&mut stream, 7),
        _ => return refuse(&mut stream, 3),
    }
    let messages = field("messages").and_then(|m| m.as_array()).filter(|m| !m.is_empty());
    let named = match model { Some("stand-in") => 1, Some(_) => 0, None => 2 };
    let facts = [5, json.is_some() as u8, named, messages.is_some() as u8, (field("stream").and_then(|s| s.as_bool()) == Some(true)) as u8];
    let code = say(&facts).first().copied().unwrap_or(2);
    if code == 2 { return refuse(&mut stream, 1); }
    // A model this endpoint does not itself serve, or none named, may be one a program on this machine has.
    // The kinds of provider are tried in the order the rule gives; with no answer from it, only this device is asked.
    if named != 1 {
        let order = crate::hub::order();
        let order = if order.is_empty() { vec!["device".to_string()] } else { order };
        for place in order {
            if place == "device" && try_local(&mut stream, setup, 1, model, private, &only, &body)? { return Ok(()); }
            if place == "other" {
                if let Some(status) = crate::hub::try_others(&mut stream, model, private, keyed, &only, &body, crate::keys::person(bearer.as_deref()).as_deref(), yes, &crate::keys::decide(bearer.as_deref(), "provider", false, "funded"))? { LAST.with(|l| l.set(status)); return Ok(()); }
            }
        }
    }
    if code == 3 { return refuse(&mut stream, 2); }
    // The stand-in model has no vocabulary: the prompt only seeds it, by the first bytes of its BLAKE3.
    let prompt = serde_json::to_vec(messages.expect("the model took the request")).unwrap_or_default();
    let seed = u32::from_be_bytes(blake3::hash(&prompt).as_bytes()[..4].try_into().expect("four bytes")) as u64;
    let count = field("max_tokens").or(field("max_completion_tokens")).and_then(|n| n.as_u64()).unwrap_or(12).clamp(1, 64);
    let request = Request { seed, count, private, referee: true };
    let created = (SystemTime::now().duration_since(UNIX_EPOCH).map(|d| d.as_secs()).unwrap_or(0) as u32).to_be_bytes();
    let mut sent = 0u64;
    let out = run_with(&request, &setup.providers, &mut |token, label| {
        if code != 0 { return; }
        // The head goes out with the first released token, so a reply that never starts can still be refused plainly.
        if sent == 0 { LAST.with(|l| l.set(200)); let _ = head(&mut stream, "200 OK", "text/event-stream", None); }
        let _ = stream.write_all(&say(&[&[0, token as u8, label_code(label), (sent == 0) as u8][..], &created].concat())).and_then(|_| stream.flush());
        sent += 1;
    });
    let done = out.state.phase == 2;
    if code == 0 && sent > 0 {
        return stream.write_all(&say(&[&[1, !done as u8][..], &created, &[out.tokens.len() as u8]].concat()));
    }
    if !done { return refuse(&mut stream, if out.placed == "none" { 6 } else { 5 }); }
    // A whole reply carries the weakest label any of its tokens has.
    let label = out.labels.iter().map(|l| label_code(l)).max().unwrap_or(2);
    let text: Vec<u8> = out.tokens.iter().flat_map(|t| say(&[4, *t as u8])).collect();
    whole(&mut stream, "200 OK", &say(&[&[2, label][..], &created, &[out.tokens.len() as u8], &text].concat()))
}

/// Serves the endpoint on 127.0.0.1 until the process ends.
pub fn serve_with(setup: Setup) -> SocketAddr { serve_on(0, setup) }

/// As `serve_with`, on a port of the caller's choosing (0 lets the system pick).
pub fn serve_on(port: u16, setup: Setup) -> SocketAddr {
    let listener = TcpListener::bind(("127.0.0.1", port)).expect("bind");
    let address = listener.local_addr().expect("address");
    let _ = PORT.set(address.port());
    crate::connect::load_shared();
    let setup = Arc::new(setup);
    std::thread::spawn(move || {
        for stream in listener.incoming().flatten() {
            let setup = setup.clone();
            std::thread::spawn(move || { let _ = answer(stream, &setup); });
        }
    });
    address
}

/// Serves over these providers alone: no program on this machine is asked.
pub fn serve(providers: Vec<Provider>) -> SocketAddr { serve_with(Setup { providers, added: vec![], table: false }) }
