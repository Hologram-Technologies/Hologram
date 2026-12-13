//! One list of providers for a model: programs on this device, then providers the person added by base address
//! and their own key there. Whether a provider is used, and in what order the kinds are tried, is the rules app's
//! answer (play/app/src/App.lex.tex, providerRule and orderRule); nothing here ranks by price or speed.
//! Also the pairing of a web page on another origin with this device: the person approves it once, in this device's
//! own window, and the page then holds a grant for that origin alone.
//! Test stage: added providers and grants are kept in memory until the program ends.
use crate::fill::rule;
use std::io::{BufRead, BufReader, Read, Write};
use std::net::{TcpListener, TcpStream, ToSocketAddrs};
use std::sync::{Arc, Mutex, OnceLock};
use std::time::{Duration, Instant};

/// Where a provider answers: plain or encrypted, host, port, and the path its API lives under.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Base { pub tls: bool, pub host: String, pub port: u16, pub prefix: String }

impl Base {
    /// "https://host[:port]/path", "http://host[:port]/path", or "host:port"; with no path, /v1.
    pub fn parse(text: &str) -> Option<Base> {
        let t = text.trim().trim_end_matches('/');
        let (tls, rest) = if let Some(r) = t.strip_prefix("https://") { (true, r) } else if let Some(r) = t.strip_prefix("http://") { (false, r) } else { (false, t) };
        let (authority, path) = match rest.find('/') { Some(i) => (&rest[..i], &rest[i..]), None => (rest, "") };
        let (host, port) = match authority.rsplit_once(':') { Some((h, p)) => (h, p.parse().ok()?), None => (authority, if tls { 443 } else { 80 }) };
        let fine_host = !host.is_empty() && host.len() < 254 && host.chars().all(|c| c.is_ascii_alphanumeric() || ".-".contains(c));
        let fine_path = path.len() < 200 && path.chars().all(|c| c.is_ascii_alphanumeric() || "/-_.".contains(c));
        if !fine_host || !fine_path || port == 0 { return None; }
        Some(Base { tls, host: host.to_ascii_lowercase(), port, prefix: if path.is_empty() { "/v1".into() } else { path.into() } })
    }
    fn host_header(&self) -> String { if self.port == if self.tls { 443 } else { 80 } { self.host.clone() } else { format!("{}:{}", self.host, self.port) } }
    pub fn url(&self) -> String { format!("{}://{}{}", if self.tls { "https" } else { "http" }, self.host_header(), self.prefix) }
}

#[derive(Clone)]
pub struct Gateway { pub name: String, pub base: Base, pub key: String }
static GATEWAYS: Mutex<Vec<Gateway>> = Mutex::new(Vec::new());

/// Bytes from the system's secure random source, as the TLS library's provider gives them.
#[allow(deprecated)] // ring's provider: no post-quantum key exchange; enough for this test stage.
pub fn random_hex(bytes: usize) -> String {
    let mut b = vec![0u8; bytes];
    rustls::crypto::ring::default_provider().secure_random.fill(&mut b).expect("the system's random source");
    b.iter().map(|x| format!("{x:02x}")).collect()
}

/// The key apps on this device send. Made once per run; it keeps other pages from spending the person's provider keys.
pub fn device_key() -> &'static str {
    static KEY: OnceLock<String> = OnceLock::new();
    KEY.get_or_init(|| format!("hh-{}", random_hex(16)))
}

pub fn add(name: &str, address: &str, key: &str) -> bool {
    let Some(base) = Base::parse(address) else { return false };
    let fine = !name.trim().is_empty() && name.len() < 60 && name.chars().all(|c| c.is_ascii_alphanumeric() || " .-_".contains(c)) && key.len() < 400 && key.chars().all(|c| c.is_ascii_graphic());
    if fine {
        let mut all = GATEWAYS.lock().unwrap();
        all.retain(|g| !g.name.eq_ignore_ascii_case(name.trim()));
        all.push(Gateway { name: name.trim().to_string(), base, key: key.to_string() });
    }
    fine
}

pub fn remove(name: &str) -> bool {
    let mut all = GATEWAYS.lock().unwrap();
    let before = all.len();
    all.retain(|g| !g.name.eq_ignore_ascii_case(name));
    all.len() != before
}

/// A connection to a provider, plain or encrypted.
enum Conn { Plain(TcpStream), Tls(Box<rustls::StreamOwned<rustls::ClientConnection, TcpStream>>) }
impl Read for Conn {
    fn read(&mut self, b: &mut [u8]) -> std::io::Result<usize> { match self { Conn::Plain(s) => s.read(b), Conn::Tls(s) => s.read(b) } }
}
impl Write for Conn {
    fn write(&mut self, b: &[u8]) -> std::io::Result<usize> { match self { Conn::Plain(s) => s.write(b), Conn::Tls(s) => s.write(b) } }
    fn flush(&mut self) -> std::io::Result<()> { match self { Conn::Plain(s) => s.flush(), Conn::Tls(s) => s.flush() } }
}

/// Certificates from the system's own store; nothing is trusted that the system does not trust.
#[allow(deprecated)]
fn tls_config() -> Option<Arc<rustls::ClientConfig>> {
    static CONFIG: OnceLock<Option<Arc<rustls::ClientConfig>>> = OnceLock::new();
    CONFIG.get_or_init(|| {
        let mut roots = rustls::RootCertStore::empty();
        for cert in rustls_native_certs::load_native_certs().certs { let _ = roots.add(cert); }
        if roots.is_empty() { return None; }
        let config = rustls::ClientConfig::builder_with_provider(Arc::new(rustls::crypto::ring::default_provider()))
            .with_safe_default_protocol_versions().ok()?.with_root_certificates(roots).with_no_client_auth();
        Some(Arc::new(config))
    }).clone()
}

fn connect(b: &Base, wait: Duration) -> Option<Conn> {
    let at = (b.host.as_str(), b.port).to_socket_addrs().ok()?.next()?;
    let s = TcpStream::connect_timeout(&at, Duration::from_secs(3)).ok()?;
    s.set_read_timeout(Some(wait)).ok()?;
    if !b.tls { return Some(Conn::Plain(s)); }
    let name = rustls::pki_types::ServerName::try_from(b.host.clone()).ok()?;
    let c = rustls::ClientConnection::new(tls_config()?, name).ok()?;
    Some(Conn::Tls(Box::new(rustls::StreamOwned::new(c, s))))
}

fn send(c: &mut Conn, g: &Gateway, method: &str, path: &str, body: &[u8]) -> std::io::Result<()> {
    let auth = if g.key.is_empty() { String::new() } else { format!("Authorization: Bearer {}\r\n", g.key) };
    write!(c, "{method} {}{path} HTTP/1.1\r\nHost: {}\r\n{auth}Accept: application/json, text/event-stream\r\nAccept-Encoding: identity\r\nContent-Type: application/json\r\nContent-Length: {}\r\nConnection: close\r\n\r\n",
           g.base.prefix, g.base.host_header(), body.len())?;
    c.write_all(body)?;
    c.flush()
}

/// One whole request to a provider and its status and body; `None` when it cannot be reached or answers no status.
pub fn call(g: &Gateway, method: &str, path: &str, body: &[u8]) -> Option<(u16, Vec<u8>)> {
    let mut c = connect(&g.base, Duration::from_secs(30))?;
    send(&mut c, g, method, path, body).ok()?;
    let all = read_all(&mut c);
    let code = std::str::from_utf8(all.get(9..12)?).ok()?.parse().ok()?;
    let at = all.windows(4).position(|w| w == b"\r\n\r\n")? + 4;
    let rest = &all[at..];
    let chunked = all[..at].to_ascii_lowercase().windows(26).any(|w| w == b"transfer-encoding: chunked");
    Some((code, if chunked { crate::serve::unchunk(rest)? } else { rest.to_vec() }))
}

/// Everything the other side sends until it closes; an encrypted connection closed without its last message still counts.
fn read_all(c: &mut impl Read) -> Vec<u8> {
    let (mut out, mut buf) = (Vec::new(), [0u8; 16384]);
    while let Ok(n) = c.read(&mut buf) { if n == 0 { break; } out.extend_from_slice(&buf[..n]); }
    out
}

/// The model ids a provider lists, or nothing when it does not answer with a list. Kept for a minute.
fn models(g: &Gateway) -> Option<Vec<String>> {
    static SEEN: Mutex<Vec<(String, Base, Instant, Option<Vec<String>>)>> = Mutex::new(Vec::new());
    if let Some((_, _, at, list)) = SEEN.lock().unwrap().iter().find(|(n, b, _, _)| *n == g.name && *b == g.base) {
        if at.elapsed() < Duration::from_secs(if list.is_some() { 60 } else { 10 }) { return list.clone(); }
    }
    let list = models_now(g);
    let mut seen = SEEN.lock().unwrap();
    seen.retain(|(n, _, _, _)| *n != g.name);
    seen.push((g.name.clone(), g.base.clone(), Instant::now(), list.clone()));
    list
}

fn models_now(g: &Gateway) -> Option<Vec<String>> {
    let mut c = connect(&g.base, Duration::from_secs(10))?;
    send(&mut c, g, "GET", "/models", b"").ok()?;
    let all = read_all(&mut c);
    if !all.starts_with(b"HTTP/1.1 200") && !all.starts_with(b"HTTP/1.0 200") { return None; }
    let split = all.windows(4).position(|w| w == b"\r\n\r\n")?;
    let chunked = String::from_utf8_lossy(&all[..split]).to_ascii_lowercase().contains("transfer-encoding: chunked");
    let body = if chunked { crate::serve::unchunk(&all[split + 4..])? } else { all[split + 4..].to_vec() };
    let list: serde_json::Value = serde_json::from_slice(&body).ok()?;
    list.get("data")?.as_array()?.iter().map(|m| m.get("id")?.as_str().map(str::to_string)).collect()
}

/// Every model id the added providers list, as a JSON array. They are asked at the same time.
pub fn listed() -> String {
    let all = GATEWAYS.lock().unwrap().clone();
    let lists: Vec<Option<Vec<String>>> = std::thread::scope(|s| all.iter().map(|g| s.spawn(move || models(g))).collect::<Vec<_>>().into_iter().map(|h| h.join().unwrap_or(None)).collect());
    let mut ids: Vec<String> = lists.into_iter().flatten().flatten().filter(|id| id.len() < 200).collect();
    ids.sort();
    ids.dedup();
    format!("[{}]", ids.iter().map(|id| text(id)).collect::<Vec<_>>().join(","))
}

/// One entry of the provider catalogue in the rules app: name, kind, address, how replies are checked, and a note
/// (why it cannot be called from here yet, when it cannot).
#[derive(Clone)]
pub struct Known { pub name: String, pub kind: String, pub address: String, pub checked: String, pub note: String }

/// The catalogue, read from the rules app until it says "end"; kept once read whole.
pub fn catalogue() -> Vec<Known> {
    static ALL: OnceLock<Vec<Known>> = OnceLock::new();
    if let Some(all) = ALL.get() { return all.clone(); }
    let mut all = Vec::new();
    for i in 0..100 {
        let Some(row) = rule(&format!("c{i:02}")) else { return all };
        if row == "end" { let _ = ALL.set(all.clone()); return all; }
        let f: Vec<&str> = row.split('|').collect();
        if f.len() != 5 { return all; }
        all.push(Known { name: f[0].into(), kind: f[1].into(), address: f[2].into(), checked: f[3].into(), note: f[4].into() });
    }
    all
}

pub fn catalogue_json() -> String {
    let rows: Vec<String> = catalogue().iter().map(|k| format!("{{\"name\":{},\"kind\":{},\"address\":{},\"checked\":{},\"note\":{}}}",
        text(&k.name), text(&k.kind), text(&k.address), text(&k.checked), text(&k.note))).collect();
    format!("[{}]", rows.join(","))
}

/// What the page says about an added provider: its kind and how its replies are checked, from the catalogue.
fn described(g: &Gateway) -> (&'static str, String) {
    match catalogue().into_iter().find(|k| !k.address.is_empty() && Base::parse(&k.address).as_ref() == Some(&g.base)) {
        Some(k) if k.kind == "decentralized" => ("Decentralized network", k.checked),
        Some(k) => ("Another company", k.checked),
        None => ("Another provider", "Not checked".to_string()),
    }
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
    let gateways = GATEWAYS.lock().unwrap().clone();
    let lists: Vec<Option<Vec<String>>> = std::thread::scope(|s| gateways.iter().map(|g| s.spawn(move || models(g))).collect::<Vec<_>>().into_iter().map(|h| h.join().unwrap_or(None)).collect());
    for place in order() {
        if place == "device" {
            for (name, list, used) in devices {
                let served = list.as_ref().is_some_and(|l| l.iter().any(|m| m == model));
                let why = if list.is_none() { "not running" } else if !served { "does not have this model" } else if *used { "" } else { "not used for this request" };
                out.push(format!("{{\"name\":{},\"where\":\"This device\",\"address\":\"\",\"checked\":\"Runs on your machine\",\"paid\":\"Free\",\"used\":{used},\"why\":{}}}", text(name), text(why)));
            }
        } else if place == "other" {
            for (g, list) in gateways.iter().zip(&lists) {
                let served = list.as_ref().is_some_and(|l| l.iter().any(|m| m == model));
                let used = other_used(list.is_some(), served, private, keyed);
                let why = if list.is_none() { "not answering" } else if !served { "does not have this model" } else if private { "kept on your devices" } else if !keyed { "needs this device's key" } else if used.is_none() { "the rule did not answer" } else { "" };
                let (place, checked) = described(g);
                out.push(format!("{{\"name\":{},\"where\":\"{place}\",\"address\":{},\"checked\":{},\"paid\":\"Your key\",\"used\":{},\"why\":{}}}", text(&g.name), text(&g.base.url()), text(&checked), used == Some(true), text(why)));
            }
        }
    }
    format!("[{}]", out.join(","))
}

/// Status line and headers of a provider's answer, without those this endpoint sets itself.
fn read_head(up: &mut BufReader<Conn>) -> Option<(u16, String, Vec<String>)> {
    let mut status = String::new();
    if up.read_line(&mut status).ok()? == 0 { return None; }
    let code = status.split_whitespace().nth(1)?.parse().ok()?;
    let mut kept = Vec::new();
    loop {
        let mut line = String::new();
        if up.read_line(&mut line).ok()? == 0 || line.trim().is_empty() { break; }
        let name = line.split(':').next().unwrap_or("").trim().to_ascii_lowercase();
        if name.starts_with("access-control-") || ["connection", "keep-alive", "vary"].contains(&name.as_str()) { continue; }
        kept.push(line);
    }
    Some((code, status, kept))
}

fn ours(name: &str) -> String {
    format!("{}Access-Control-Expose-Headers: X-Holohub-Provider\r\nX-Holohub-Provider: {name}\r\nConnection: close\r\n", crate::serve::cors_lines())
}

/// Sends a chat request to the added providers the rule says to use, in the person's order. A provider that refuses
/// or fails before its reply starts is passed over for the next; if all refuse, the last refusal is passed on.
/// For a provider the hub holds an account with, the person's call uses the key Router.Connect picks: the one made for
/// them, a new one capped at their limit, or the hub's shared key; and with no yes from them, none (they are asked).
pub fn try_others(stream: &mut TcpStream, model: Option<&str>, private: bool, keyed: bool, only: &[String], body: &[u8], person: Option<&str>, yes: bool, pays: &str) -> std::io::Result<Option<u16>> {
    // `pays`: the hubKey word's answer for a call the hub pays a provider for ("wallet" to go ahead, or a refusal's
    // name, such as "limit" once the person's limit is used up). Until Payments' wallet is wired, the hub's own
    // account at the provider stands in for it, so the word is asked with the wallet "funded".
    let Some(model) = model else { return Ok(None) };
    let mut refused: Option<(u16, Vec<u8>)> = None;
    let eligible: Vec<Gateway> = GATEWAYS.lock().unwrap().clone().into_iter().filter(|g| {
        if !only.is_empty() && !only.iter().any(|o| o.eq_ignore_ascii_case(&g.name)) { return false; }
        let list = models(g);
        let served = list.as_ref().is_some_and(|l| l.iter().any(|m| m == model));
        other_used(list.is_some(), served, private, keyed) == Some(true)
    }).collect();
    // The routing field is this router's alone (OpenRouter's name for it); providers that check their fields refuse it.
    let forwarded: Vec<u8> = match serde_json::from_slice::<serde_json::Value>(body) {
        Ok(serde_json::Value::Object(mut m)) => {
            m.remove("provider");
            // A metered call must report its cost; a stream reports it only with usage switched on.
            if person.is_some() && m.get("stream").and_then(|s| s.as_bool()) == Some(true) {
                let o = m.entry("stream_options").or_insert_with(|| serde_json::json!({}));
                if let Some(o) = o.as_object_mut() { o.insert("include_usage".into(), serde_json::Value::Bool(true)); }
            }
            serde_json::to_vec(&m).unwrap_or_else(|_| body.to_vec())
        }
        _ => body.to_vec(),
    };
    let body = &forwarded[..];
    let mut asked = false;
    let mut stopped: Option<String> = None;
    for (i, g) in eligible.iter().enumerate() {
        let mut g = g.clone();
        let metered = person.filter(|_| crate::connect::ROWS.iter().any(|r| r.name == g.name));
        if crate::connect::ROWS.iter().any(|r| r.name == g.name) {
            let Some(person) = person else { continue };
            if pays != "wallet" { stopped = Some(pays.to_string()); continue }
            let cap = crate::keys::cap(person).unwrap_or(u64::MAX);
            match crate::connect::key_for(person, &g.name, false, yes, cap, crate::connect::hub_max()) {
                (crate::connect::ASK, _) => { asked = true; continue }
                (_, Some(k)) => g.key = k,
                _ => {}
            }
        }
        let g = &g;
        let Some(mut up) = connect(&g.base, Duration::from_secs(120)) else { continue };
        if send(&mut up, g, "POST", "/chat/completions", body).is_err() { continue; }
        let mut up = BufReader::new(up);
        let Some((code, status, kept)) = read_head(&mut up) else { continue };
        if code != 200 {
            let rest = read_all(&mut up);
            let mut whole = status.into_bytes();
            for h in kept { whole.extend_from_slice(h.as_bytes()); }
            whole.extend_from_slice(ours(&g.name).as_bytes());
            whole.extend_from_slice(b"\r\n");
            whole.extend_from_slice(&rest);
            // Whether to try the next provider is Router.Meter's answer (statusAction): a malformed request, a spend
            // limit reached or a too-large request stops here; only a provider's own failure moves to the next.
            let more = i + 1 < eligible.len();
            if more && crate::connect::after(code, false) == 1 { refused = Some((code, whole)); continue; }
            stream.write_all(&whole)?;
            return Ok(Some(code));
        }
        stream.write_all(status.as_bytes())?;
        for h in kept { stream.write_all(h.as_bytes())?; }
        write!(stream, "{}\r\n", ours(&g.name))?;
        match metered {
            None => { let _ = std::io::copy(&mut up, stream); }
            Some(person) => {
                // Passed on as it arrives; the tail is kept to read the cost the provider reports at the end.
                let (mut buf, mut tail) = ([0u8; 16384], Vec::new());
                while let Ok(n) = up.read(&mut buf) {
                    if n == 0 || stream.write_all(&buf[..n]).is_err() { break; }
                    tail.extend_from_slice(&buf[..n]);
                    if tail.len() > 65536 { tail.drain(..tail.len() - 32768); }
                }
                crate::keys::record(person, crate::connect::reported_cost(&tail).unwrap_or(0));
            }
        }
        return Ok(Some(code));
    }
    if let Some((code, whole)) = refused { stream.write_all(&whole)?; return Ok(Some(code)); }
    if let Some((code, b)) = stopped.as_deref().and_then(crate::keys::refusal) {
        write!(stream, "HTTP/1.1 {code} Refused\r\nContent-Type: application/json\r\nContent-Length: {}\r\n{}\r\n", b.len(), ours("holohub"))?;
        stream.write_all(&b)?;
        return Ok(Some(code));
    }
    if asked {
        let body = br#"{"error":{"code":428,"message":"Ask the person first: this call spends from their wallet. Send it again with X-Holohub-Yes: 1 once they say yes."}}"#;
        write!(stream, "HTTP/1.1 428 Precondition Required\r\nContent-Type: application/json\r\nContent-Length: {}\r\n{}\r\n", body.len(), ours("holohub"))?;
        stream.write_all(body)?;
        return Ok(Some(428));
    }
    Ok(None)
}

/// A page on another origin asking to use this device, and the grants the person gave.
struct Pending { id: String, origin: String, code: String, state: u8, token: String, delivered: bool, at: Instant }
static PENDING: Mutex<Vec<Pending>> = Mutex::new(Vec::new());
static GRANTS: Mutex<Vec<(String, String)>> = Mutex::new(Vec::new());

/// An origin may ask only if it is a whole origin: scheme, host and optional port, nothing else.
pub fn fine_origin(o: &str) -> bool {
    let rest = o.strip_prefix("https://").or_else(|| o.strip_prefix("http://"));
    rest.is_some_and(|r| !r.is_empty() && r.len() < 200 && r.chars().all(|c| c.is_ascii_alphanumeric() || ".-:".contains(c)))
}

pub fn pair_start(origin: &str) -> String {
    let id = random_hex(12);
    let n = u32::from_str_radix(&random_hex(4), 16).unwrap_or(0) % 1_000_000;
    let code = format!("{:03}-{:03}", n / 1000, n % 1000);
    let mut all = PENDING.lock().unwrap();
    all.retain(|p| p.at.elapsed() < Duration::from_secs(600));
    if all.len() >= 8 { all.remove(0); }
    all.push(Pending { id: id.clone(), origin: origin.to_string(), code: code.clone(), state: 0, token: String::new(), delivered: false, at: Instant::now() });
    format!("{{\"id\":\"{id}\",\"code\":\"{code}\"}}")
}

/// The answer a waiting page sees; the grant's token is given once, and only to the origin that asked.
pub fn pair_state(id: &str, origin: &str) -> Option<String> {
    let mut all = PENDING.lock().unwrap();
    let p = all.iter_mut().find(|p| p.id == id && p.origin == origin)?;
    Some(match p.state {
        0 => "{\"state\":\"waiting\"}".to_string(),
        1 if !p.delivered => { p.delivered = true; format!("{{\"state\":\"granted\",\"token\":\"{}\"}}", p.token) }
        1 => "{\"state\":\"granted\"}".to_string(),
        _ => "{\"state\":\"refused\"}".to_string(),
    })
}

pub fn decide(id: &str, allow: bool) -> bool {
    let mut all = PENDING.lock().unwrap();
    let Some(p) = all.iter_mut().find(|p| p.id == id && p.state == 0) else { return false };
    if allow {
        p.token = format!("hg-{}", random_hex(24));
        p.state = 1;
        let mut grants = GRANTS.lock().unwrap();
        grants.retain(|(o, _)| *o != p.origin);
        grants.push((p.origin.clone(), p.token.clone()));
    } else { p.state = 2; }
    true
}

pub fn revoke(origin: &str) -> bool {
    let mut grants = GRANTS.lock().unwrap();
    let before = grants.len();
    grants.retain(|(o, _)| o != origin);
    grants.len() != before
}

/// Whether this origin was allowed and, with a token, whether it is that origin's token.
/// No token is asked only for a browser's preflight, which carries none and reads nothing.
pub fn granted(origin: &str, token: Option<&str>) -> bool {
    GRANTS.lock().unwrap().iter().any(|(o, t)| o == origin && token.map_or(true, |k| k == t))
}

/// What the device's own window shows: sites asking, sites allowed, and providers added (never their keys).
pub fn sites() -> String {
    let pending: Vec<String> = PENDING.lock().unwrap().iter().filter(|p| p.state == 0 && p.at.elapsed() < Duration::from_secs(600))
        .map(|p| format!("{{\"id\":\"{}\",\"origin\":{},\"code\":\"{}\"}}", p.id, text(&p.origin), p.code)).collect();
    let granted: Vec<String> = GRANTS.lock().unwrap().iter().map(|(o, _)| text(o)).collect();
    let providers: Vec<String> = GATEWAYS.lock().unwrap().iter().map(|g| format!("{{\"name\":{},\"address\":{},\"key\":{}}}", text(&g.name), text(&g.base.url()), !g.key.is_empty())).collect();
    format!("{{\"pending\":[{}],\"granted\":[{}],\"providers\":[{}]}}", pending.join(","), granted.join(","), providers.join(","))
}

/// A page on another origin, standing in for a model page on holohub.io: it asks to be paired with this device.
pub fn test_site(port: u16, endpoint: u16) {
    let listener = TcpListener::bind(("127.0.0.1", port)).expect("bind");
    let page = include_str!("site.html").replace("ENDPOINT", &format!("http://127.0.0.1:{endpoint}"));
    std::thread::spawn(move || {
        for mut stream in listener.incoming().flatten() {
            let mut first = String::new();
            let _ = BufReader::new(stream.try_clone().expect("clone")).read_line(&mut first);
            let _ = write!(stream, "HTTP/1.1 200 OK\r\nContent-Type: text/html; charset=utf-8\r\nContent-Length: {}\r\nCache-Control: no-store\r\nConnection: close\r\n\r\n{page}", page.len());
        }
    });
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
