//! A model's bytes fetched as ranges from several sources, each range checked against the
//! file's BLAKE3 root before it counts. Hand-written test instrument for the streaming slice:
//! the sources are this endpoint on loopback, slowed on purpose, and one of them lies.
use blake3::hazmat::{left_subtree_len, merge_subtrees_non_root, merge_subtrees_root, HasherExt, Mode};
use std::io::{Read, Seek, SeekFrom, Write};
use std::net::TcpStream;
use std::path::PathBuf;
use std::sync::atomic::{AtomicU64, AtomicU8, Ordering::Relaxed};
use std::sync::{Arc, Mutex, OnceLock};
use std::time::{Duration, Instant};

/// Bytes in one range: 1024 chunks of the hash tree, so each range is one whole subtree.
pub const GROUP: u64 = 1 << 20;
pub type Value = [u8; 32];

/// The tree value of one range that starts at `offset` in the file.
pub fn leaf(offset: u64, data: &[u8]) -> Value {
    let mut h = blake3::Hasher::new();
    h.set_input_offset(offset).update(data);
    h.finalize_non_root()
}

fn inner(values: &[Value], size: u64) -> Value {
    if size <= GROUP { return values[0]; }
    let left = left_subtree_len(size);
    let n = (left / GROUP) as usize;
    merge_subtrees_non_root(&inner(&values[..n], left), &inner(&values[n..], size - left), Mode::Hash)
}

/// The root that a list of range values stands for, or nothing when the list cannot be a file of that size.
pub fn root(values: &[Value], size: u64) -> Option<Value> {
    if size <= GROUP || values.len() as u64 != size.div_ceil(GROUP) { return None; }
    let left = left_subtree_len(size);
    let n = (left / GROUP) as usize;
    Some(*merge_subtrees_root(&inner(&values[..n], left), &inner(&values[n..], size - left), Mode::Hash).as_bytes())
}

pub fn values_of(file: &mut std::fs::File, size: u64) -> std::io::Result<Vec<Value>> {
    let mut out = Vec::new();
    let mut buf = vec![0u8; GROUP as usize];
    let mut offset = 0;
    while offset < size {
        let n = GROUP.min(size - offset) as usize;
        file.read_exact(&mut buf[..n])?;
        out.push(leaf(offset, &buf[..n]));
        offset += n as u64;
    }
    Ok(out)
}

/// Where Ollama keeps the weights file of a model it has pulled.
pub fn weights(model: &str) -> Option<PathBuf> {
    let (name, tag) = model.split_once(':').unwrap_or((model, "latest"));
    if !name.chars().chain(tag.chars()).all(|c| c.is_ascii_alphanumeric() || "._-".contains(c)) { return None; }
    let home = PathBuf::from(std::env::var_os("USERPROFILE").or_else(|| std::env::var_os("HOME"))?).join(".ollama").join("models");
    let text = std::fs::read(home.join("manifests").join("registry.ollama.ai").join("library").join(name).join(tag)).ok()?;
    let v: serde_json::Value = serde_json::from_slice(&text).ok()?;
    let layer = v["layers"].as_array()?.iter().find(|l| l["mediaType"] == "application/vnd.ollama.image.model")?;
    Some(home.join("blobs").join(layer["digest"].as_str()?.replace(':', "-")))
}

/// Where the proved rules app answers (the Prism app in ../play, served by prism-code on loopback).
pub const RULES: u16 = 8790;

/// Asks the rules app one question and gives its answer, or nothing when it does not answer.
/// Every decision in this file is its answer: no rule is restated here.
pub fn rule(request: &str) -> Option<String> {
    let body = format!("{{\"version\":1,\"name\":\"application.invoke\",\"payload\":\"{request}\"}}");
    let mut s = TcpStream::connect(("127.0.0.1", RULES)).ok()?;
    write!(s, "POST /_hologram/intent HTTP/1.1\r\nHost: 127.0.0.1\r\nContent-Type: application/json\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{body}", body.len()).ok()?;
    let mut all = Vec::new();
    s.read_to_end(&mut all).ok()?;
    let at = all.windows(4).position(|w| w == b"\r\n\r\n")? + 4;
    let raw = &all[at..];
    let json = crate::serve::unchunk(raw).unwrap_or_else(|| raw.to_vec());
    let v: serde_json::Value = serde_json::from_slice(&json).ok()?;
    Some(v["outputs"][0].as_str()?.to_string())
}

pub const SOURCES: usize = 3;
/// The source that lies, and which of its ranges it spoils.
const LIAR: usize = 2;
fn spoiled(range: usize) -> bool { range % 7 == 3 }

pub struct Fill {
    pub model: String,
    path: PathBuf,
    pub size: u64,
    pub root: Value,
    values: Vec<Value>,
    rate: u64,
    /// Per range: 0 waiting, 1 being fetched, 2 + source once checked.
    state: Vec<AtomicU8>,
    pub checked: AtomicU64,
    pub rejected: AtomicU64,
    pub hashing: AtomicU64,
    /// Questions put to the rules app, the time they took, and whether it ever failed to answer or said fail.
    pub asked: AtomicU64,
    pub asking: AtomicU64,
    pub stopped: AtomicU8,
    /// Per source: 0 in use, 1 struck for a range that did not check.
    struck: [AtomicU8; SOURCES],
    started: Instant,
    prepared: u64,
    pub ended: AtomicU64,
}

static FILL: OnceLock<Mutex<Option<Arc<Fill>>>> = OnceLock::new();
fn slot() -> &'static Mutex<Option<Arc<Fill>>> { FILL.get_or_init(|| Mutex::new(None)) }
pub fn current() -> Option<Arc<Fill>> { slot().lock().unwrap().clone() }

/// Starts fetching `model` through this endpoint at `port`, each source held to `rate` megabytes a second.
pub fn start(model: &str, rate: u64, port: u16) -> Option<Arc<Fill>> {
    static PREPARED: OnceLock<Mutex<Vec<(String, u64, Vec<Value>, u64)>>> = OnceLock::new();
    let path = weights(model)?;
    let mut file = std::fs::File::open(&path).ok()?;
    let size = file.metadata().ok()?.len();
    let cache = PREPARED.get_or_init(|| Mutex::new(vec![]));
    let known = cache.lock().unwrap().iter().find(|p| p.0 == model && p.1 == size).cloned();
    let (values, prepared) = match known {
        Some(p) => (p.2, p.3),
        None => {
            let t = Instant::now();
            let values = values_of(&mut file, size).ok()?;
            let ms = t.elapsed().as_millis() as u64;
            cache.lock().unwrap().push((model.to_string(), size, values.clone(), ms));
            (values, ms)
        }
    };
    let fill = Arc::new(Fill {
        model: model.to_string(), path, size, root: root(&values, size)?, rate: rate.clamp(1, 2000),
        state: values.iter().map(|_| AtomicU8::new(0)).collect(), values,
        checked: AtomicU64::new(0), rejected: AtomicU64::new(0), hashing: AtomicU64::new(0), asked: AtomicU64::new(0), asking: AtomicU64::new(0), stopped: AtomicU8::new(0),
        struck: [AtomicU8::new(0), AtomicU8::new(0), AtomicU8::new(0)], started: Instant::now(), prepared, ended: AtomicU64::new(0),
    });
    *slot().lock().unwrap() = Some(fill.clone());
    for source in 0..SOURCES {
        let fill = fill.clone();
        std::thread::spawn(move || fill.fetch_from(source, port));
    }
    Some(fill)
}

impl Fill {
    pub fn ranges(&self) -> usize { self.values.len() }
    fn length(&self, range: usize) -> usize { GROUP.min(self.size - range as u64 * GROUP) as usize }

    /// What a source sends for one range. The liar changes one byte in some of its ranges.
    pub fn serve(&self, source: usize, range: usize, out: &mut TcpStream) -> std::io::Result<()> {
        if range >= self.ranges() { return out.write_all(b"HTTP/1.1 404 Not Found\r\nContent-Length: 0\r\nConnection: close\r\n\r\n"); }
        let mut data = vec![0u8; self.length(range)];
        let mut file = std::fs::File::open(&self.path)?;
        file.seek(SeekFrom::Start(range as u64 * GROUP))?;
        file.read_exact(&mut data)?;
        if source == LIAR && spoiled(range) { let at = data.len() / 2; data[at] ^= 1; }
        // Held to the stated rate: the time this many bytes would take on such a line.
        std::thread::sleep(Duration::from_micros(data.len() as u64 * 1_000_000 / (self.rate << 20)));
        write!(out, "HTTP/1.1 200 OK\r\nContent-Type: application/octet-stream\r\nContent-Length: {}\r\nConnection: close\r\n\r\n", data.len())?;
        out.write_all(&data)
    }

    fn fetch(&self, source: usize, range: usize, port: u16) -> Option<Vec<u8>> {
        let mut s = TcpStream::connect(("127.0.0.1", port)).ok()?;
        write!(s, "GET /__test/source/{source}/{range} HTTP/1.1\r\nHost: 127.0.0.1\r\nConnection: close\r\n\r\n").ok()?;
        let mut all = Vec::with_capacity(GROUP as usize + 256);
        s.read_to_end(&mut all).ok()?;
        let at = all.windows(4).position(|w| w == b"\r\n\r\n")? + 4;
        if !all.starts_with(b"HTTP/1.1 200") { return None; }
        Some(all.split_off(at))
    }

    /// One source's part: take the earliest range nobody has, fetch it, check it, and count it only if it checks.
    /// A source whose range does not check is not asked again.
    fn fetch_from(&self, source: usize, port: u16) {
        loop {
            let Some(range) = (0..self.ranges()).find(|r| self.state[*r].compare_exchange(0, 1, Relaxed, Relaxed).is_ok()) else { break };
            let data = self.fetch(source, range, port);
            let t = Instant::now();
            let good = data.as_ref().is_some_and(|d| d.len() == self.length(range) && leaf(range as u64 * GROUP, d) == self.values[range]);
            self.hashing.fetch_add(t.elapsed().as_micros() as u64, Relaxed);
            let spare = (0..SOURCES).any(|s| s != source && self.struck[s].load(Relaxed) == 0);
            let t = Instant::now();
            let answer = rule(&format!("r{}{}", good as u8, spare as u8));
            self.asked.fetch_add(1, Relaxed);
            self.asking.fetch_add(t.elapsed().as_micros() as u64, Relaxed);
            match answer.as_deref() {
                Some("accept") => {
                    self.state[range].store(2 + source as u8, Relaxed);
                    if self.checked.fetch_add(1, Relaxed) + 1 == self.ranges() as u64 { self.ended.store(self.started.elapsed().as_millis() as u64, Relaxed); }
                }
                Some("elsewhere") => {
                    self.state[range].store(0, Relaxed);
                    self.rejected.fetch_add(1, Relaxed);
                    self.struck[source].store(1, Relaxed);
                    break;
                }
                // "fail", or no answer from the rules app: nothing counts without its word.
                other => {
                    self.state[range].store(0, Relaxed);
                    self.stopped.store(if other.is_none() { 2 } else { 1 }, Relaxed);
                    break;
                }
            }
        }
    }

    pub fn json(&self) -> String {
        let hex: String = self.root.iter().map(|b| format!("{b:02x}")).collect();
        let state: String = self.state.iter().map(|s| (b'0' + s.load(Relaxed)) as char).collect();
        let struck: Vec<String> = self.struck.iter().map(|s| s.load(Relaxed).to_string()).collect();
        format!("{{\"model\":\"{}\",\"size\":{},\"root\":\"{hex}\",\"ranges\":{},\"checked\":{},\"rejected\":{},\"hash_ms\":{},\"prepare_ms\":{},\"elapsed_ms\":{},\"ended_ms\":{},\"rate\":{},\"asked\":{},\"ask_ms\":{},\"stopped\":{},\"struck\":[{}],\"state\":\"{state}\"}}",
            self.model, self.size, self.ranges(), self.checked.load(Relaxed), self.rejected.load(Relaxed), self.hashing.load(Relaxed) / 1000, self.prepared,
            self.started.elapsed().as_millis(), self.ended.load(Relaxed), self.rate, self.asked.load(Relaxed), self.asking.load(Relaxed) / 1000, self.stopped.load(Relaxed), struck.join(","))
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn ranges_stand_for_the_plain_hash_and_a_changed_byte_is_seen() {
        for size in [GROUP + 1, 3 * GROUP, 5 * GROUP + 777, 8 * GROUP] {
            let data: Vec<u8> = (0..size).map(|i| (i * 31 % 251) as u8).collect();
            let values: Vec<Value> = data.chunks(GROUP as usize).enumerate().map(|(i, c)| leaf(i as u64 * GROUP, c)).collect();
            assert_eq!(root(&values, size).unwrap(), *blake3::hash(&data).as_bytes(), "size {size}");
            let mut bad = data[GROUP as usize..].chunks(GROUP as usize).next().unwrap().to_vec();
            bad[0] ^= 1;
            assert_ne!(leaf(GROUP, &bad), values[1]);
            // The same bytes offered at another place do not check either.
            assert_ne!(leaf(0, &data[GROUP as usize..][..1]), leaf(GROUP, &data[GROUP as usize..][..1]));
            let mut forged = values.clone();
            forged[0][0] ^= 1;
            assert_ne!(root(&forged, size), root(&values, size));
        }
    }
}
