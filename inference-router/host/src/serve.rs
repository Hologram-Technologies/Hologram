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
    for (t, name) in named_tools(setup) {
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
        write!(stream, "Access-Control-Allow-Origin: *\r\nAccess-Control-Expose-Headers: X-Holohub-Provider\r\nX-Holohub-Provider: {name}\r\n")?;
        std::io::copy(&mut up, stream)?;
        return Ok(true);
    }
    Ok(false)
}

thread_local! { static LAST: std::cell::Cell<u16> = const { std::cell::Cell::new(0) }; }

fn head(stream: &mut TcpStream, status: &str, kind: &str, length: Option<usize>) -> std::io::Result<()> {
    let length = length.map(|n| format!("Content-Length: {n}\r\n")).unwrap_or_default();
    write!(stream, "HTTP/1.1 {status}\r\nContent-Type: {kind}\r\n{length}Access-Control-Allow-Origin: *\r\nConnection: close\r\n\r\n")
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

fn answer_one(mut stream: TcpStream, setup: &Setup, kind: &mut &'static str) -> std::io::Result<()> {
    stream.set_read_timeout(Some(Duration::from_secs(30)))?;
    let mut reader = BufReader::new(stream.try_clone()?);
    let mut first = String::new();
    reader.read_line(&mut first)?;
    let (mut length, mut keyed) = (0usize, false);
    loop {
        let mut line = String::new();
        if reader.read_line(&mut line)? == 0 || line.trim().is_empty() { break; }
        if let Some((name, value)) = line.split_once(':') {
            if name.eq_ignore_ascii_case("content-length") { length = value.trim().parse().unwrap_or(0); }
            if name.eq_ignore_ascii_case("authorization") { keyed = value.trim().strip_prefix("Bearer ") == Some(crate::hub::device_key()); }
        }
    }
    if length > 1 << 20 { return refuse(&mut stream, 1); }
    let mut body = vec![0u8; length];
    reader.read_exact(&mut body)?;
    let mut parts = first.split_whitespace();
    let method = ["", "GET", "POST", "PUT", "PATCH", "DELETE"].iter().position(|m| Some(*m) == parts.clone().next()).unwrap_or(0) as u8;
    let path = parts.nth(1).unwrap_or("").split('?').next().unwrap_or("");
    // Not part of the API: the watch page and its counters, and a browser's question before it sends JSON.
    if method == 1 && path == "/__test" { LAST.with(|l| l.set(0)); head(&mut stream, "200 OK", "text/html; charset=utf-8", Some(WATCH.len()))?; return stream.write_all(WATCH.as_bytes()); }
    if method == 1 && path == "/__test/stats" { let b = stats_json(); head(&mut stream, "200 OK", "application/json", Some(b.len()))?; return stream.write_all(b.as_bytes()); }
    if method == 1 && path == "/__test/play" { head(&mut stream, "200 OK", "text/html; charset=utf-8", Some(PLAY.len()))?; return stream.write_all(PLAY.as_bytes()); }
    if method == 1 && path == "/__test/hub" { head(&mut stream, "200 OK", "text/html; charset=utf-8", Some(HUB.len()))?; return stream.write_all(HUB.as_bytes()); }
    if method == 1 && path == "/__test/device" {
        // No cross-origin header here: only this endpoint's own page may read the device's key.
        let b = format!("{{\"key\":\"{}\"}}", crate::hub::device_key());
        return write!(stream, "HTTP/1.1 200 OK\r\nContent-Type: application/json\r\nContent-Length: {}\r\nCache-Control: no-store\r\nConnection: close\r\n\r\n{b}", b.len());
    }
    if let Some(rest) = path.strip_prefix("/__test/providers/") {
        let (private, model) = rest.split_once('/').map(|(p, m)| (p == "1", m)).unwrap_or((false, rest));
        let devices: Vec<(String, Option<Vec<String>>, bool)> = named_tools(setup).into_iter().map(|(t, name)| {
            let list = models_of(t);
            let served = list.as_ref().is_some_and(|l| l.iter().any(|m| m == model));
            let used = local_used(t, if list.is_some() { "yes" } else { "silent" }, private, served);
            (name, list, used)
        }).filter(|(_, list, _)| list.is_some()).collect();
        let b = crate::hub::rows(&devices, model, private, keyed);
        head(&mut stream, "200 OK", "application/json", Some(b.len()))?;
        return stream.write_all(b.as_bytes());
    }
    if method == 1 && path == "/__test/models" {
        // The models of the providers the person added, for the page's list; shown only with the device's key.
        let b = if keyed { crate::hub::listed() } else { "[]".to_string() };
        head(&mut stream, "200 OK", "application/json", Some(b.len()))?;
        return stream.write_all(b.as_bytes());
    }
    if method == 2 && path == "/__test/gateway" {
        let v: serde_json::Value = serde_json::from_slice(&body).unwrap_or_default();
        let done = keyed && crate::hub::add(v["name"].as_str().unwrap_or(""), v["address"].as_str().unwrap_or(""), v["key"].as_str().unwrap_or(""));
        let b = format!("{{\"added\":{done}}}");
        head(&mut stream, if done { "200 OK" } else { "400 Bad Request" }, "application/json", Some(b.len()))?;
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
    if first.starts_with("OPTIONS ") {
        *kind = "preflight";
        LAST.with(|l| l.set(204));
        return stream.write_all(b"HTTP/1.1 204 No Content\r\nAccess-Control-Allow-Origin: *\r\nAccess-Control-Allow-Methods: GET, POST, OPTIONS\r\nAccess-Control-Allow-Headers: *\r\nAccess-Control-Max-Age: 600\r\nContent-Length: 0\r\nConnection: close\r\n\r\n");
    }
    let operation = uor_surface_route::run(uor_surface_route::Bytes::lit(&[&[method][..], path.as_bytes()].concat())).ok().and_then(|b| b.octets().first().copied());
    // The facts the models decide on. Reading them out of the JSON is this file's; deciding is theirs.
    let json: Option<serde_json::Value> = serde_json::from_slice(&body).ok().filter(|v: &serde_json::Value| v.is_object());
    let field = |name: &str| json.as_ref().and_then(|v| v.get(name));
    let model = field("model").and_then(|m| m.as_str());
    let private = field("provider").and_then(|p| p.get("data_collection")).and_then(|d| d.as_str()) == Some("deny");
    // The person's own filter, in the field OpenRouter's API uses for it: only these providers, by name.
    let only: Vec<String> = field("provider").and_then(|p| p.get("only")).and_then(|o| o.as_array()).map(|a| a.iter().filter_map(|n| n.as_str().map(str::to_string)).collect()).unwrap_or_default();
    *kind = match operation { Some(1) => "chat", Some(2) => "models", Some(3) => "not offered", Some(5) => "messages", Some(6) => "responses", Some(7) => "embeddings", _ => "other" };
    match operation {
        Some(1) => {}
        // Messages, responses and embeddings are served only by a program on this machine that has the model.
        Some(kind @ 5..=7) => {
            if json.is_none() { return refuse(&mut stream, 1); }
            if try_local(&mut stream, setup, kind - 3, model, private, &only, &body)? { return Ok(()); }
            return refuse(&mut stream, 2);
        }
        Some(2) => {
            // The list is this endpoint's own model and every model a program on this machine has, each named once.
            let mut ids: Vec<String> = tools_of(setup).into_iter().filter_map(models_of).flatten()
                .filter(|id| id != "stand-in" && !id.is_empty() && id.len() < 200 && id.bytes().all(|b| b.is_ascii_alphanumeric() || b"._:/-@".contains(&b))).collect();
            ids.sort();
            ids.dedup();
            ids.truncate(98);
            let entries: Vec<u8> = ids.iter().flat_map(|id| say(&[&[8][..], id.as_bytes()].concat())).collect();
            return whole(&mut stream, "200 OK", &say(&[&[9, ids.len() as u8][..], &entries].concat()));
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
                if let Some(status) = crate::hub::try_others(&mut stream, model, private, keyed, &only, &body)? { LAST.with(|l| l.set(status)); return Ok(()); }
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
