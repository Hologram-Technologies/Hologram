//! One address for every provider, in the shape of OpenRouter's API: the model list, the providers, a model's
//! endpoints. Every byte answered is written by the Wire model (LexLean); which operation a request is, the Surface
//! model decides. This file reads the providers' public model lists (tools/rows.mjs writes them) and joins ids.
//! Hand-written edges, named: reading the rows file; joining a model to its providers by exact id, or by the
//! Hugging Face id a provider itself states (nothing guessed); this device's own model put first.
use std::collections::BTreeMap;

/// The name this device answers under, as a provider of its own model.
pub const DEVICE: &str = "This device";

fn safe_id(id: &str) -> bool { !id.is_empty() && id.len() < 200 && id.bytes().all(|b| b.is_ascii_alphanumeric() || b"._:/-@+".contains(&b)) }
fn safe_name(n: &str) -> bool { !n.is_empty() && n.len() < 60 && n.bytes().all(|b| b.is_ascii_alphanumeric() || b" .-_".contains(&b)) }
pub fn slug(n: &str) -> String { n.to_ascii_lowercase().chars().map(|c| if c.is_ascii_alphanumeric() { c } else { '-' }).collect() }

/// (provider, models: (shown id, the id at the provider)) in the catalogue's order.
pub fn rows() -> Vec<(String, Vec<(String, String)>)> {
    let Ok(path) = std::env::var("HUB_ROWS") else { return Vec::new() };
    let all: Vec<serde_json::Value> = std::fs::read_to_string(path).ok().and_then(|t| serde_json::from_str(&t).ok()).unwrap_or_default();
    all.iter().filter_map(|r| {
        let name = r["provider"].as_str().filter(|n| safe_name(n))?.to_string();
        let models = r["models"].as_array().map(|l| l.iter().filter_map(|m| {
            let id = m["id"].as_str().filter(|i| safe_id(i))?;
            Some((m["hf"].as_str().filter(|h| safe_id(h)).unwrap_or(id).to_string(), id.to_string()))
        }).collect()).unwrap_or_default();
        Some((name, models))
    }).collect()
}

/// Every model a provider lists, by the id shown, each once, in alphabetical order.
pub fn listed() -> Vec<String> {
    let mut seen: BTreeMap<String, String> = BTreeMap::new();
    for (_, models) in rows() { for (shown, _) in models { seen.entry(shown.to_ascii_lowercase()).or_insert(shown); } }
    seen.into_values().collect()
}

/// The providers: this device first, then the catalogue's.
pub fn providers(say: impl Fn(&[u8]) -> Vec<u8>) -> Vec<u8> {
    let names: Vec<String> = std::iter::once(DEVICE.to_string()).chain(rows().into_iter().map(|(n, _)| n)).collect();
    let entries: Vec<u8> = names.iter().enumerate().flat_map(|(i, n)| say(&[&[11, (i == 0) as u8][..], n.as_bytes(), &[0], slug(n).as_bytes()].concat())).collect();
    say(&[&[10][..], &entries].concat())
}

/// The endpoints of one model, or None when nothing this device knows serves it.
pub fn endpoints(model: &str, say: impl Fn(&[u8]) -> Vec<u8>) -> Option<Vec<u8>> {
    let mut found: Vec<(String, String, u8)> = Vec::new();
    if model == crate::chats::MODEL { found.push((DEVICE.to_string(), model.to_string(), 1)); }
    for (name, models) in rows() {
        for (shown, id) in models { if shown.eq_ignore_ascii_case(model) || id.eq_ignore_ascii_case(model) { found.push((name.clone(), id, 0)); break; } }
    }
    if found.is_empty() { return None; }
    let entries: Vec<u8> = found.iter().enumerate().flat_map(|(i, (p, id, free))|
        say(&[&[12, (i == 0) as u8, *free][..], p.as_bytes(), &[0], id.as_bytes(), &[0], slug(p).as_bytes()].concat())).collect();
    Some(say(&[&[13][..], model.as_bytes(), &[0], &entries].concat()))
}

