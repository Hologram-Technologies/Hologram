//! The first stage of one list of providers for a model: programs on this device, then providers the person
//! added with their own key. Whether a provider is used, and in what order the kinds are tried, is the rules
//! app's answer (play/app/src/App.lex.tex, providerRule and orderRule); nothing here ranks by price or speed.
//! Test stage: added providers are reached over plain HTTP only, and are kept in memory until the program ends.
use crate::fill::rule;
use std::io::{BufRead, BufReader, Read, Write};
use std::net::{TcpListener, TcpStream, ToSocketAddrs};
use std::sync::{Mutex, OnceLock};
use std::time::Duration;

#[derive(Clone)]
pub struct Gateway { pub name: String, pub address: String, pub key: String }
static GATEWAYS: Mutex<Vec<Gateway>> = Mutex::new(Vec::new());

/// The key apps on this device send. Made once per run from the clock and the process, which is enough to keep
/// another page in the browser from spending the person's provider keys; it is not a secret between machines.
pub fn device_key() -> &'static str {
    static KEY: OnceLock<String> = OnceLock::new();
    KEY.get_or_init(|| {
        let now = std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map(|d| d.as_nanos()).unwrap_or(0);
        let seed = format!("{now} {} {:p}", std::process::id(), &GATEWAYS);
        format!("hh-{}", &blake3::hash(seed.as_bytes()).to_hex()[..32])
    })
}

pub fn add(name: &str, address: &str, key: &str) -> bool {
    let fine = !name.is_empty() && name.len() < 60 && name.chars().all(|c| c.is_ascii_alphanumeric() || " .-_".contains(c)) && address.to_socket_addrs().is_ok();
    if fine {
        let mut all = GATEWAYS.lock().unwrap();
        all.retain(|g| !g.name.eq_ignore_ascii_case(name));
        all.push(Gateway { name: name.to_string(), address: address.to_string(), key: key.to_string() });
    }
    fine
}

fn connect(address: &str) -> Option<TcpStream> {
    let at = address.to_socket_addrs().ok()?.next()?;
    let s = TcpStream::connect_timeout(&at, Duration::from_millis(500)).ok()?;
    s.set_read_timeout(Some(Duration::from_secs(120))).ok()?;
    Some(s)
}

/// The model ids a provider lists, or nothing when it does not answer with a list.
fn models(g: &Gateway) -> Option<Vec<String>> {
    let mut s = connect(&g.address)?;
    s.set_read_timeout(Some(Duration::from_secs(3))).ok()?;
    write!(s, "GET /v1/models HTTP/1.1\r\nHost: {}\r\nAuthorization: Bearer {}\r\nAccept: application/json\r\nConnection: close\r\n\r\n", g.address, g.key).ok()?;
    let mut all = Vec::new();
    s.read_to_end(&mut all).ok()?;
    if !all.starts_with(b"HTTP/1.1 200") && !all.starts_with(b"HTTP/1.0 200") { return None; }
    let split = all.windows(4).position(|w| w == b"\r\n\r\n")?;
    let chunked = String::from_utf8_lossy(&all[..split]).to_ascii_lowercase().contains("transfer-encoding: chunked");
    let body = if chunked { crate::serve::unchunk(&all[split + 4..])? } else { all[split + 4..].to_vec() };
    let list: serde_json::Value = serde_json::from_slice(&body).ok()?;
    list.get("data")?.as_array()?.iter().map(|m| m.get("id")?.as_str().map(str::to_string)).collect()
}

/// Every model id the added providers list, as a JSON array.
pub fn listed() -> String {
    let ids: Vec<String> = GATEWAYS.lock().unwrap().clone().iter().filter_map(models).flatten().filter(|id| id.len() < 200).map(|id| text(&id)).collect();
    format!("[{}]", ids.join(","))
}

/// The kinds of provider in the order the rule gives them.
pub fn order() -> Vec<String> { (0..4).filter_map(|rank| rule(&format!("o{rank}"))).collect() }

/// The rule's answer for an added provider, from what it is and what the request is.
fn other_used(answers: bool, served: bool, private: bool, keyed: bool) -> Option<bool> {
    rule(&format!("p3{}{}1{}{}", answers as u8, served as u8, private as u8, keyed as u8)).map(|a| a == "use")
}

fn text(s: &str) -> String { serde_json::Value::String(s.to_string()).to_string() }

/// Every provider for a model as one list, in the order they would be tried, each with the rule's answer.
pub fn rows(devices: &[(String, Option<Vec<String>>, bool)], model: &str, private: bool, keyed: bool) -> String {
    let mut out = Vec::new();
    for place in order() {
        if place == "device" {
            for (name, list, used) in devices {
                let served = list.as_ref().is_some_and(|l| l.iter().any(|m| m == model));
                let why = if list.is_none() { "not running" } else if !served { "does not have this model" } else if *used { "" } else { "not used for this request" };
                out.push(format!("{{\"name\":{},\"where\":\"This device\",\"checked\":\"Runs on your machine\",\"paid\":\"Free\",\"used\":{used},\"why\":{}}}", text(name), text(why)));
            }
        } else if place == "other" {
            for g in GATEWAYS.lock().unwrap().clone() {
                let list = models(&g);
                let served = list.as_ref().is_some_and(|l| l.iter().any(|m| m == model));
                let used = other_used(list.is_some(), served, private, keyed);
                let why = if list.is_none() { "not answering" } else if !served { "does not have this model" } else if private { "kept on your devices" } else if !keyed { "needs this device's key" } else if used.is_none() { "the rule did not answer" } else { "" };
                out.push(format!("{{\"name\":{},\"where\":\"Another company\",\"checked\":\"Not checked\",\"paid\":\"Your key\",\"used\":{},\"why\":{}}}", text(&g.name), used == Some(true), text(why)));
            }
        }
    }
    format!("[{}]", out.join(","))
}

/// Sends a chat request to the first added provider the rule says to use; its reply is passed on as it is.
pub fn try_others(stream: &mut TcpStream, model: Option<&str>, private: bool, keyed: bool, only: &[String], body: &[u8]) -> std::io::Result<Option<u16>> {
    let Some(model) = model else { return Ok(None) };
    for g in GATEWAYS.lock().unwrap().clone() {
        if !only.is_empty() && !only.iter().any(|o| o.eq_ignore_ascii_case(&g.name)) { continue; }
        let list = models(&g);
        let served = list.as_ref().is_some_and(|l| l.iter().any(|m| m == model));
        if other_used(list.is_some(), served, private, keyed) != Some(true) { continue; }
        let Some(mut up) = connect(&g.address) else { continue };
        write!(up, "POST /v1/chat/completions HTTP/1.1\r\nHost: {}\r\nAuthorization: Bearer {}\r\nContent-Type: application/json\r\nContent-Length: {}\r\nConnection: close\r\n\r\n", g.address, g.key, body.len())?;
        up.write_all(body)?;
        let mut up = BufReader::new(up);
        let mut status = String::new();
        up.read_line(&mut status)?;
        stream.write_all(status.as_bytes())?;
        write!(stream, "Access-Control-Allow-Origin: *\r\nAccess-Control-Expose-Headers: X-Holohub-Provider\r\nX-Holohub-Provider: {}\r\n", g.name)?;
        std::io::copy(&mut up, stream)?;
        return Ok(Some(status.split_whitespace().nth(1).and_then(|s| s.parse().ok()).unwrap_or(0)));
    }
    Ok(None)
}

pub const TEST_KEY: &str = "test-key-not-a-secret";

/// A provider for tests on 127.0.0.1: one model, a fixed reply in the common chat shape, and it refuses a wrong key.
pub fn test_gateway(port: u16) {
    let listener = TcpListener::bind(("127.0.0.1", port)).expect("bind");
    std::thread::spawn(move || {
        for mut stream in listener.incoming().flatten() {
            std::thread::spawn(move || {
                let mut reader = BufReader::new(stream.try_clone().expect("clone"));
                let mut first = String::new();
                let _ = reader.read_line(&mut first);
                let (mut length, mut keyed) = (0usize, false);
                loop {
                    let mut line = String::new();
                    if reader.read_line(&mut line).unwrap_or(0) == 0 || line.trim().is_empty() { break; }
                    let Some((name, value)) = line.split_once(':') else { continue };
                    if name.eq_ignore_ascii_case("content-length") { length = value.trim().parse().unwrap_or(0); }
                    if name.eq_ignore_ascii_case("authorization") { keyed = value.trim() == format!("Bearer {TEST_KEY}"); }
                }
                let mut body = vec![0u8; length.min(1 << 20)];
                let _ = reader.read_exact(&mut body);
                let json = |status: &str, b: &str| format!("HTTP/1.1 {status}\r\nContent-Type: application/json\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{b}", b.len());
                if !keyed { let _ = stream.write_all(json("401 Unauthorized", "{\"error\":{\"message\":\"wrong key\"}}").as_bytes()); return; }
                if first.starts_with("GET /v1/models") { let _ = stream.write_all(json("200 OK", "{\"object\":\"list\",\"data\":[{\"id\":\"test/cloud-small\",\"object\":\"model\"}]}").as_bytes()); return; }
                let request: serde_json::Value = serde_json::from_slice(&body).unwrap_or_default();
                let words = "This reply came from the test provider, which stands in for another company's service reached with your own key.";
                if request["stream"].as_bool() != Some(true) {
                    let b = format!("{{\"id\":\"test\",\"object\":\"chat.completion\",\"model\":\"test/cloud-small\",\"choices\":[{{\"index\":0,\"message\":{{\"role\":\"assistant\",\"content\":{}}},\"finish_reason\":\"stop\"}}]}}", text(words));
                    let _ = stream.write_all(json("200 OK", &b).as_bytes());
                    return;
                }
                let _ = stream.write_all(b"HTTP/1.1 200 OK\r\nContent-Type: text/event-stream\r\nConnection: close\r\n\r\n");
                for word in words.split_inclusive(' ') {
                    let chunk = format!("data: {{\"id\":\"test\",\"object\":\"chat.completion.chunk\",\"model\":\"test/cloud-small\",\"choices\":[{{\"index\":0,\"delta\":{{\"content\":{}}},\"finish_reason\":null}}]}}\n\n", text(word));
                    if stream.write_all(chunk.as_bytes()).and_then(|_| stream.flush()).is_err() { return; }
                    std::thread::sleep(Duration::from_millis(25));
                }
                let _ = stream.write_all(b"data: {\"id\":\"test\",\"object\":\"chat.completion.chunk\",\"model\":\"test/cloud-small\",\"choices\":[{\"index\":0,\"delta\":{},\"finish_reason\":\"stop\"}]}\n\ndata: [DONE]\n\n");
            });
        }
    });
}
