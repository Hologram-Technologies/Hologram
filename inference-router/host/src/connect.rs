//! A person reaches a provider without an account of their own there. Which key a call uses, whether a new key is made,
//! and how far it may spend are Router.Connect's answers (connectAnswer, mintLimit); what to do after a provider's
//! answer is Router.Meter's (statusAction). This file only reads the hub's key files, asks the provider to make or
//! delete a key, and keeps the keys it made.
//! Ledger debt: io-files (key files), io-http-client (the provider's key API), io-storage (made keys), io-clock.
//!
//! The hub's keys are read from files the owner writes, named by HUB_<PROVIDER>_KEY_FILE (an inference key, the shared
//! key) and HUB_<PROVIDER>_ADMIN_FILE (an admin key, which makes per-person keys). Neither is ever printed or logged.
//! A person is known here only by the BLAKE3 hash of their HoloHub key; the provider never learns who they are.
use crate::hub::{self, Base, Gateway};
use std::sync::Mutex;
use std::time::{SystemTime, UNIX_EPOCH};

/// A provider the hub has an account with: its row in Router.Connect (veniceField) and its limits on made keys.
/// `floor`: the least cap, in millionths, a key needs before the provider runs a call on it (measured, see
/// compute-providers.md); below it no key is made and the hub's shared, metered key is used.
pub struct Row { pub name: &'static str, pub base: &'static str, pub keys_max: u64, pub mints_per_minute: u64, pub floor: u64 }
pub const ROWS: [Row; 1] = [Row { name: "venice", base: "https://api.venice.ai/api/v1", keys_max: 500, mints_per_minute: 20, floor: 100_000 }];

/// Router.Connect's answers.
pub const OWN: u64 = 0;
pub const MINTED: u64 = 1;
pub const MINT: u64 = 2;
pub const SHARED: u64 = 3;
pub const ASK: u64 = 4;

#[derive(Clone)]
struct Made { person: String, provider: String, id: String, key: String, expires: u64 }
static MADE: Mutex<Option<Vec<Made>>> = Mutex::new(None);
static MINTS: Mutex<Vec<u64>> = Mutex::new(Vec::new());

fn now() -> u64 { SystemTime::now().duration_since(UNIX_EPOCH).map(|d| d.as_secs()).unwrap_or(0) }
fn store_file() -> String { std::env::var("HUB_PROVIDER_KEYS").unwrap_or_else(|_| "hub-provider-keys.json".into()) }

/// The one `NAME=value` line of a key file; nothing else in the file is read.
fn key_file(provider: &str, kind: &str, line: &str) -> Option<String> {
    let path = std::env::var(format!("HUB_{}_{kind}_FILE", provider.to_ascii_uppercase())).ok()?;
    let text = std::fs::read_to_string(path).ok()?;
    text.lines().find_map(|l| l.trim().strip_prefix(line)).map(|v| v.trim().trim_matches('"').to_string()).filter(|v| !v.is_empty())
}
fn admin(provider: &str) -> Option<String> { key_file(provider, "ADMIN", "VENICE_ADMIN_KEY=") }

/// Adds the hub's shared key for every provider whose key file is named, as a gateway the router may use.
pub fn load_shared() -> Vec<&'static str> {
    ROWS.iter().filter(|r| key_file(r.name, "KEY", "VENICE_API_KEY=").is_some_and(|k| hub::add(r.name, r.base, &k))).map(|r| r.name).collect()
}

fn with<T>(f: impl FnOnce(&mut Vec<Made>) -> T) -> T {
    let mut m = MADE.lock().unwrap();
    let all = m.get_or_insert_with(|| {
        let v: serde_json::Value = std::fs::read(store_file()).ok().and_then(|b| serde_json::from_slice(&b).ok()).unwrap_or_default();
        v.as_array().map(|a| a.iter().filter_map(|x| Some(Made {
            person: x["person"].as_str()?.into(), provider: x["provider"].as_str()?.into(), id: x["id"].as_str()?.into(),
            key: x["key"].as_str()?.into(), expires: x["expires"].as_u64()?,
        })).collect()).unwrap_or_default()
    });
    f(all)
}
fn persist(all: &[Made]) {
    let v: Vec<serde_json::Value> = all.iter().map(|m| serde_json::json!({"person": m.person, "provider": m.provider, "id": m.id, "key": m.key, "expires": m.expires})).collect();
    let _ = std::fs::write(store_file(), serde_json::to_vec(&v).unwrap_or_default());
}

/// Millionths of a dollar as the decimal text a provider's API takes, with no floating point.
fn dollars(m: u64) -> String { format!("{}.{:06}", m / 1_000_000, m % 1_000_000) }

/// What Router.Connect answers for this person and provider, with the facts it decides on.
pub fn answer(person: &str, provider: &str, own: bool, yes: bool, cap: u64, hub_max: u64) -> u64 {
    let Some(row) = ROWS.iter().find(|r| r.name == provider) else { return ASK };
    let state = with(|all| match all.iter().find(|m| m.person == person && m.provider == provider) {
        None => 0, Some(m) if m.expires > now() => 1, Some(_) => 2,
    });
    let active = with(|all| all.iter().filter(|m| m.provider == provider && m.expires > now()).count() as u64);
    let minute = { let mut t = MINTS.lock().unwrap(); t.retain(|at| now() - at < 60); t.len() as u64 };
    uor_router_connect::run(0, 0, own as u64, state, admin(provider).is_some() as u64, active, row.keys_max, minute, row.mints_per_minute, yes as u64, cap, hub_max, row.floor)
}

/// The key this person's call to the provider uses, making one capped at `cap` millionths when Router.Connect says to.
/// `None` means: use the hub's shared key (metered per person), or ask the person first, as `answer` says.
pub fn key_for(person: &str, provider: &str, own: bool, yes: bool, cap: u64, hub_max: u64) -> (u64, Option<String>) {
    match answer(person, provider, own, yes, cap, hub_max) {
        MINTED => (MINTED, with(|all| all.iter().find(|m| m.person == person && m.provider == provider).map(|m| m.key.clone()))),
        MINT => match mint(person, provider, uor_router_mint_limit::run(cap, hub_max)) { Some(k) => (MINT, Some(k)), None => (SHARED, None) },
        other => (other, None),
    }
}

/// Asks the provider for a new inference key with its own spend limit and a one-day life; keeps it for this person.
fn mint(person: &str, provider: &str, limit: u64) -> Option<String> {
    let row = ROWS.iter().find(|r| r.name == provider)?;
    let g = Gateway { name: provider.into(), base: Base::parse(row.base)?, key: admin(provider)? };
    let expires = now() + 86_400;
    let day = |s: u64| { let d = s / 86_400; civil(d) };
    let body = format!(r#"{{"apiKeyType":"INFERENCE","description":"holohub {}","consumptionLimit":{{"usd":{}}},"limitPeriod":"LIFETIME","expiresAt":"{}"}}"#,
                       &hub::random_hex(4), dollars(limit), day(expires + 86_400));
    MINTS.lock().unwrap().push(now());
    let (code, answer) = hub::call(&g, "POST", "/api_keys", body.as_bytes())?;
    if code != 200 { return None; }
    let v: serde_json::Value = serde_json::from_slice(&answer).ok()?;
    let (id, key) = (v["data"]["id"].as_str()?.to_string(), v["data"]["apiKey"].as_str()?.to_string());
    with(|all| {
        // A person holds at most one key per provider: an expired one is deleted at the provider and replaced.
        for old in all.iter().filter(|m| m.person == person && m.provider == provider) { let _ = hub::call(&g, "DELETE", &format!("/api_keys?id={}", old.id), b""); }
        all.retain(|m| !(m.person == person && m.provider == provider));
        all.push(Made { person: person.into(), provider: provider.into(), id, key: key.clone(), expires });
        persist(all);
    });
    Some(key)
}

/// Deletes every key this hub made for the person, at the provider and here.
pub fn forget(person: &str) -> usize {
    with(|all| {
        let mine: Vec<Made> = all.iter().filter(|m| m.person == person).cloned().collect();
        for m in &mine {
            if let (Some(row), Some(a)) = (ROWS.iter().find(|r| r.name == m.provider), admin(&m.provider)) {
                if let Some(base) = Base::parse(row.base) { let _ = hub::call(&Gateway { name: m.provider.clone(), base, key: a }, "DELETE", &format!("/api_keys?id={}", m.id), b""); }
            }
        }
        all.retain(|m| m.person != person);
        persist(all);
        mine.len()
    })
}

/// The most any one made key may spend, in millionths: HUB_PERSON_MAX, or one dollar.
pub fn hub_max() -> u64 { std::env::var("HUB_PERSON_MAX").ok().and_then(|v| v.parse().ok()).unwrap_or(1_000_000) }

/// The `cost.usd` a provider reports in a reply (Venice puts it in the body, or in a stream's last event), in whole
/// millionths rounded down, so a person is never charged more than the provider reported. Read from the number's own
/// text, with no floating point: "0.000132775", "1.3e-4" and "2" all parse.
pub fn reported_cost(reply: &[u8]) -> Option<u64> {
    let text = std::str::from_utf8(reply).ok()?;
    let at = text.rfind("\"cost\":{")?;
    let rest = &text[at..];
    let v = &rest[rest.find("\"usd\":")? + 6..];
    let end = v.find(|c: char| c == ',' || c == '}').unwrap_or(v.len());
    decimal_millionths(v[..end].trim())
}

fn decimal_millionths(n: &str) -> Option<u64> {
    let (mantissa, exp) = match n.split_once(['e', 'E']) { Some((m, e)) => (m, e.parse::<i64>().ok()?), None => (n, 0) };
    let (whole, part) = mantissa.split_once('.').unwrap_or((mantissa, ""));
    if whole.is_empty() || !whole.bytes().chain(part.bytes()).all(|b| b.is_ascii_digit()) { return None }
    let digits = format!("{whole}{part}");
    // value = digits * 10^(exp - part.len()); millionths = value * 10^6, rounded down.
    let shift = exp - part.len() as i64 + 6;
    let d = digits.trim_start_matches('0');
    if d.is_empty() { return Some(0) }
    if shift >= 0 { d.parse::<u64>().ok()?.checked_mul(10u64.checked_pow(shift as u32)?) }
    else { let cut = d.len() as i64 + shift; if cut <= 0 { Some(0) } else { d[..cut as usize].parse().ok() } }
}

/// Router.Meter's answer after a provider's status: 0 done, 1 try the next provider, 2 stop and pass the answer on.
pub fn after(status: u16, started: bool) -> u64 { uor_router_status::run(status as u64, started as u64) }

/// Days since 1970-01-01 as YYYY-MM-DD (Howard Hinnant's civil-from-days), integers only.
fn civil(z: u64) -> String {
    let z = z as i64 + 719_468;
    let era = z.div_euclid(146_097);
    let doe = z - era * 146_097;
    let yoe = (doe - doe / 1460 + doe / 36_524 - doe / 146_096) / 365;
    let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
    let mp = (5 * doy + 2) / 153;
    let d = doy - (153 * mp + 2) / 5 + 1;
    let m = if mp < 10 { mp + 3 } else { mp - 9 };
    format!("{:04}-{:02}-{:02}", yoe + era * 400 + (m <= 2) as i64, m, d)
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test] fn dates() { assert_eq!(civil(0), "1970-01-01"); assert_eq!(civil(20_800), "2026-12-13"); }
    #[test] fn costs_read_as_reported() {
        assert_eq!(reported_cost(br#"{"cost":{"usd":0.00013277500000000002,"diem":0}}"#), Some(132));
        assert_eq!(reported_cost(br#"x "cost":{"diem":0,"usd":1.3e-4}"#), Some(130));
        assert_eq!(reported_cost(br#"{"cost":{"usd":2}}"#), Some(2_000_000));
        assert_eq!(reported_cost(br#"{"cost":{"usd":0}}"#), Some(0));
        assert_eq!(reported_cost(br#"{"usage":{}}"#), None);
    }
    #[test] fn money_has_no_float() { assert_eq!(dollars(1_000_000), "1.000000"); assert_eq!(dollars(1_000), "0.001000"); }
}
