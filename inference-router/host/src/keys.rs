//! The one HoloHub key. Who pays for a request is the hubKey word's answer; the bytes of every key answer are the Keys
//! model's. This file keeps the keys (only a BLAKE3 hash of each, never the key) and moves bytes.

use std::sync::Mutex;
use std::time::{SystemTime, UNIX_EPOCH};

#[derive(Clone)]
pub struct Key {
    pub hash: String,
    pub name: String,
    pub label: String,
    pub created: u64,
    /// Unix seconds of the last request this key was admitted for; 0 for never. Also when it last changed.
    pub used: u64,
    pub updated: u64,
    pub disabled: bool,
    /// Unix seconds; 0 for never.
    pub expires: u64,
    /// Millionths of a dollar; none for no limit.
    pub limit: Option<u64>,
    /// (day, paid from the wallet, spent on own provider keys), millionths of a dollar.
    pub spent: Vec<(u64, u64, u64)>,
}

#[derive(Default)]
struct Store { keys: Vec<Key>, credit_total: u64, credit_used: u64 }

static STORE: Mutex<Option<Store>> = Mutex::new(None);

fn file() -> String { std::env::var("HUB_KEYS").unwrap_or_else(|_| "hub-keys.json".to_string()) }
fn now() -> u64 { SystemTime::now().duration_since(UNIX_EPOCH).map(|d| d.as_secs()).unwrap_or(0) }

fn with<T>(f: impl FnOnce(&mut Store) -> T) -> T {
    let mut s = STORE.lock().unwrap();
    let store = s.get_or_insert_with(|| std::fs::read(file()).ok().and_then(|b| serde_json::from_slice(&b).ok()).map(|v| load(&v)).unwrap_or_default());
    f(store)
}

fn load(v: &serde_json::Value) -> Store {
    let n = |v: &serde_json::Value, k: &str| v.get(k).and_then(|x| x.as_u64()).unwrap_or(0);
    let s = |v: &serde_json::Value, k: &str| v.get(k).and_then(|x| x.as_str()).unwrap_or("").to_string();
    let keys = v.get("keys").and_then(|k| k.as_array()).map(|a| a.iter().map(|k| Key {
        hash: s(k, "hash"), name: s(k, "name"), label: s(k, "label"), created: n(k, "created"), used: n(k, "used"), updated: n(k, "updated"),
        disabled: k.get("disabled").and_then(|d| d.as_bool()).unwrap_or(false), expires: n(k, "expires"),
        limit: k.get("limit").and_then(|l| l.as_u64()),
        spent: k.get("spent").and_then(|x| x.as_array()).map(|a| a.iter().filter_map(|e| Some((e.get(0)?.as_u64()?, e.get(1)?.as_u64()?, e.get(2)?.as_u64()?))).collect()).unwrap_or_default(),
    }).filter(|k| !k.hash.is_empty()).collect()).unwrap_or_default();
    Store { keys, credit_total: n(v, "credit_total"), credit_used: n(v, "credit_used") }
}

fn persist(s: &Store) {
    let keys: Vec<serde_json::Value> = s.keys.iter().map(|k| serde_json::json!({
        "hash": k.hash, "name": k.name, "label": k.label, "created": k.created, "used": k.used, "updated": k.updated, "disabled": k.disabled,
        "expires": k.expires, "limit": k.limit, "spent": k.spent.iter().map(|(d, a, b)| [*d, *a, *b]).collect::<Vec<_>>() })).collect();
    let v = serde_json::json!({ "keys": keys, "credit_total": s.credit_total, "credit_used": s.credit_used });
    if let Ok(b) = serde_json::to_vec_pretty(&v) { let _ = std::fs::write(file(), b); }
}

fn keys_model(input: &[u8]) -> Vec<u8> {
    uor_keys::run(uor_keys::Bytes::lit(input)).map(|b| b.octets().to_vec()).unwrap_or_else(|_| vec![0xff])
}

/// Whether a text has the shape of a HoloHub key, as the Keys model reads it.
pub fn shaped(text: &str) -> bool { keys_model(&[&[0][..], text.as_bytes()].concat()) == b"1" }

/// A request text names a HoloHub key when it starts as one; anything else is not this module's.
pub fn names_key(bearer: Option<&str>) -> bool { bearer.is_some_and(|b| b.starts_with("hh_")) }

fn hash(text: &str) -> String { blake3::hash(text.as_bytes()).to_hex().to_string() }

/// What is left of the limit the person set on their HoloHub key, in millionths; none when they set no limit.
pub fn cap(person: &str) -> Option<u64> {
    with(|s| s.keys.iter().find(|k| k.hash == person).and_then(|k| k.limit.map(|l| l.saturating_sub(spent_in(k, u64::MAX).0))))
}

/// Adds what a person's call cost the hub to today's line of their key, in millionths; their limit counts it.
pub fn record(person: &str, paid: u64) {
    if paid == 0 { return }
    let today = now() / 86400;
    with(|s| if let Some(k) = s.keys.iter_mut().find(|k| k.hash == person) {
        match k.spent.iter_mut().find(|(d, _, _)| *d == today) { Some(e) => e.1 = e.1.saturating_add(paid), None => k.spent.push((today, paid, 0)) }
        k.updated = now();
        persist(s);
    });
}

/// The person a request is from, as the hash of a HoloHub key this endpoint holds; never the key itself.
pub fn person(bearer: Option<&str>) -> Option<String> { let (_, state, k) = facts(bearer); k.filter(|_| state == "active").map(|k| k.hash) }

/// The hubKey word's facts about a presented key, as its request words.
fn facts(bearer: Option<&str>) -> (&'static str, &'static str, Option<Key>) {
    let Some(b) = bearer.filter(|b| !b.is_empty()) else { return ("absent", "active", None) };
    if !shaped(b) { return ("malformed", "active", None) }
    let h = hash(b);
    match with(|s| s.keys.iter().find(|k| k.hash == h).cloned()) {
        None => ("unknown", "active", None),
        Some(k) => {
            let state = if k.disabled { "disabled" } else if k.expires != 0 && k.expires <= now() { "expired" } else { "active" };
            ("known", state, Some(k))
        }
    }
}

fn spent_in(k: &Key, days: u64) -> (u64, u64) {
    let today = now() / 86400;
    k.spent.iter().filter(|(d, _, _)| today - d.min(&today) < days).fold((0, 0), |(h, o), (_, a, b)| (h + a, o + b))
}

/// Who pays for one request at one place: the hubKey word's answer ("free", "own", "wallet" or a refusal's name).
/// `place` is "device" or "provider"; `own` whether the person holds their own key for it; `wallet` "funded", "empty" or
/// "none" (the provider takes no payment through HoloHub).
pub fn decide(bearer: Option<&str>, place: &str, own: bool, wallet: &str) -> String {
    let (key, state, k) = facts(bearer);
    let limit = match k.as_ref().and_then(|k| k.limit.map(|l| (l, spent_in(k, u64::MAX).0))) { None => "none", Some((l, used)) if used >= l => "reached", Some(_) => "under" };
    let request = format!("{key} {state} {place} {} {limit} {wallet}", if own { "held" } else { "none" });
    let answer = crate::hub_key(&request).unwrap_or_else(|| "unknown".to_string());
    if let (Some(k), true) = (k, matches!(answer.as_str(), "free" | "own" | "wallet")) {
        with(|s| if let Some(x) = s.keys.iter_mut().find(|x| x.hash == k.hash) { x.used = now(); persist(s); });
    }
    answer
}

const ANSWERS: [&str; 11] = ["free", "own", "wallet", "missing", "malformed", "unknown", "disabled", "expired", "limit", "nopay", "nofunds"];

/// A refusal as status and body, from the Keys model; none for an answer that admits the request.
pub fn refusal(answer: &str) -> Option<(u16, Vec<u8>)> {
    let i = ANSWERS.iter().position(|a| *a == answer)? as u8;
    let out = keys_model(&[2, i]);
    if out.len() < 4 { return None }
    Some((std::str::from_utf8(&out[..3]).ok()?.parse().ok()?, out[3..].to_vec()))
}

fn eight(n: u64) -> [u8; 8] { n.to_be_bytes() }

fn piece(k: u8) -> Vec<u8> { keys_model(&[4, k]) }
fn amount(set: bool, n: u64) -> Vec<u8> { keys_model(&[&[3, set as u8][..], &eight(n)].concat()) }

/// A key as the key routes answer it: the Keys model's fixed parts, with its amounts between them.
pub fn object(k: &Key) -> Vec<u8> {
    let (all, own_all) = spent_in(k, u64::MAX);
    let (d, od) = spent_in(k, 1);
    let (w, ow) = spent_in(k, 7);
    let (m, om) = spent_in(k, 30);
    let mut out = piece(0);
    out.extend_from_slice(k.label.as_bytes());
    out.extend(piece(1));
    out.extend(amount(k.limit.is_some(), k.limit.unwrap_or(0)));
    for (i, n) in [all, d, w, m, own_all, od, ow, om].into_iter().enumerate() { out.extend(piece(2 + i as u8)); out.extend(amount(true, n)); }
    out.extend(piece(10));
    out.extend(amount(k.limit.is_some(), k.limit.unwrap_or(0).saturating_sub(all)));
    out.extend(piece(11));
    out.extend(keys_model(&[5, k.disabled as u8]));
    out.extend(piece(12));
    out
}

/// The account's credit, from the Keys model.
pub fn credits() -> Vec<u8> {
    let (t, u) = with(|s| (s.credit_total, s.credit_used));
    [piece(13), amount(true, t), piece(14), amount(true, u), piece(15)].concat()
}

/// What a request cost, in millionths of a dollar, from the Keys model: tokens in and out, prices per million tokens in millionths.
pub fn cost(tokens_in: u32, tokens_out: u32, price_in: u32, price_out: u32) -> Option<u64> {
    let input = [&[1][..], &tokens_in.to_be_bytes(), &tokens_out.to_be_bytes(), &price_in.to_be_bytes(), &price_out.to_be_bytes()].concat();
    String::from_utf8(keys_model(&input)).ok()?.parse().ok()
}

/// A dollar amount as JSON writes it ("5", "0.25"), read as millionths without any float.
pub fn millionths(text: &str) -> Option<u64> {
    let (whole, part) = text.split_once('.').unwrap_or((text, ""));
    if whole.is_empty() || !whole.bytes().all(|b| b.is_ascii_digit()) || part.len() > 6 || !part.bytes().all(|b| b.is_ascii_digit()) { return None }
    let frac: u64 = format!("{part:0<6}").parse().ok()?;
    whole.parse::<u64>().ok()?.checked_mul(1_000_000)?.checked_add(frac)
}

fn limit_of(v: &serde_json::Value) -> Result<Option<Option<u64>>, ()> {
    match v.get("limit") {
        None => Ok(None),
        Some(serde_json::Value::Null) => Ok(Some(None)),
        Some(serde_json::Value::Number(n)) => millionths(&n.to_string()).map(|m| Some(Some(m))).ok_or(()),
        Some(_) => Err(()),
    }
}

/// Makes a key. The key itself is returned once and never kept: only its hash is.
pub fn create(body: &serde_json::Value) -> Result<(String, Vec<u8>), &'static str> {
    let name = body.get("name").and_then(|n| n.as_str()).map(str::trim).filter(|n| !n.is_empty() && n.len() <= 60 && n.chars().all(|c| !c.is_control() && c != '"' && c != '\\')).ok_or("name: a short text without quotes is required")?;
    let limit = limit_of(body).map_err(|_| "limit: a number of dollars, or null")?.flatten();
    let text = format!("hh_sk_{}", crate::hub::random_hex(32));
    if !shaped(&text) { return Err("the key could not be made") }
    let key = Key { hash: hash(&text), name: name.to_string(), label: format!("hh_sk_...{}", &text[text.len() - 4..]), created: now(), used: 0, updated: now(), disabled: false, expires: 0, limit, spent: Vec::new() };
    let object = with_hash(&key);
    with(|s| { s.keys.push(key); persist(s); });
    Ok((text, object))
}

pub fn list() -> Vec<u8> {
    let all = with(|s| s.keys.clone());
    let mut out = b"{\"data\":[".to_vec();
    for (i, k) in all.iter().enumerate() {
        if i > 0 { out.push(b','); }
        out.extend(with_hash(k));
    }
    out.extend_from_slice(b"]}");
    out
}

/// Unix seconds as an ISO 8601 time in UTC, by whole-number calendar arithmetic.
fn iso(t: u64) -> String {
    let (days, rest) = ((t / 86400) as i64, t % 86400);
    let z = days + 719468;
    let era = z.div_euclid(146097);
    let doe = z - era * 146097;
    let yoe = (doe - doe / 1460 + doe / 36524 - doe / 146096) / 365;
    let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
    let mp = (5 * doy + 2) / 153;
    let d = doy - (153 * mp + 2) / 5 + 1;
    let m = if mp < 10 { mp + 3 } else { mp - 9 };
    let y = yoe + era * 400 + (m <= 2) as i64;
    format!("{y:04}-{m:02}-{d:02}T{:02}:{:02}:{:02}Z", rest / 3600, rest / 60 % 60, rest % 60)
}

/// The key's object with the fields a listed key adds: its hash, name and times.
fn with_hash(k: &Key) -> Vec<u8> {
    let mut o = object(k);
    if o.last() == Some(&b'}') { o.pop(); }
    let used = if k.used == 0 { "null".to_string() } else { format!("\"{}\"", iso(k.used)) };
    o.extend_from_slice(format!(",\"hash\":\"{}\",\"name\":\"{}\",\"created_at\":\"{}\",\"updated_at\":\"{}\",\"last_used_at\":{used},\"external_user\":null,\"tags\":[]}}",
        k.hash, k.name, iso(k.created), iso(k.updated)).as_bytes());
    o
}

pub fn one(hash: &str) -> Option<Vec<u8>> {
    with(|s| s.keys.iter().find(|k| k.hash == hash).cloned()).map(|k| [b"{\"data\":".to_vec(), with_hash(&k), b"}".to_vec()].concat())
}

/// Changes a key's name, limit or whether it is switched off.
pub fn update(hash: &str, body: &serde_json::Value) -> Result<Option<Vec<u8>>, &'static str> {
    let limit = limit_of(body).map_err(|_| "limit: a number of dollars, or null")?;
    let name = body.get("name").map(|n| n.as_str().map(str::trim).filter(|n| !n.is_empty() && n.len() <= 60 && n.chars().all(|c| !c.is_control() && c != '"' && c != '\\')).ok_or("name: a short text without quotes")).transpose()?;
    let disabled = body.get("disabled").map(|d| d.as_bool().ok_or("disabled: true or false")).transpose()?;
    let changed = with(|s| {
        let k = s.keys.iter_mut().find(|k| k.hash == hash)?;
        if let Some(l) = limit { k.limit = l; }
        if let Some(n) = name { k.name = n.to_string(); }
        if let Some(d) = disabled { k.disabled = d; }
        k.updated = now();
        let k = k.clone();
        persist(s);
        Some(k)
    });
    Ok(changed.map(|k| [b"{\"data\":".to_vec(), with_hash(&k), b"}".to_vec()].concat()))
}

pub fn delete(hash: &str) -> bool {
    with(|s| { let before = s.keys.len(); s.keys.retain(|k| k.hash != hash); let gone = s.keys.len() != before; if gone { persist(s); } gone })
}

/// The key a request carries, as the `GET /key` route answers it; none for a key that is not known.
pub fn current(bearer: Option<&str>) -> Option<Vec<u8>> {
    let (_, _, k) = facts(bearer);
    k.map(|k| [b"{\"data\":".to_vec(), object(&k), b"}".to_vec()].concat())
}
