// The published Linux image, made ready once on first start (machine_prepare): Hologram's own page hands the core the
// release's machine/debian-base.json, and the core fetches the two files it names, unpacks them and imports them into
// the machine store with hologram-hv's own import. After that every start is a wake by the published base's κ.
//
// What decides is κ, never the host or the page: a file is used only when hologram-hv's import of its bytes gives
// the record, kernel, initrd and disk κ the manifest names. The record holds no path, so its κ is the same on every PC.
// An image from before had the disk's local path in its record: for those the core's map from the published base to the
// one its own import made (bases.json) still opens the local one. Each file's SHA-256 and length are an early answer,
// checked as the bytes arrive so a wrong file stops before it is unpacked. Files come only from this repository's
// releases, over HTTPS (rustls), following GitHub's redirect to its download host.
//
// The disk is unpacked from zstd as it arrives (no compressed copy kept) into the app's data folder, where it stays:
// hologram-hv opens it under a copy-on-write overlay at each wake. Progress reaches the page as
// window.__hologramMachineProgress({ stage, done, total }).

use std::collections::BTreeMap;
use std::fs::{self, File};
use std::io::{self, BufWriter, Read, Write};
use std::path::{Component, Path, PathBuf};
use std::sync::Mutex;
use std::time::{Duration, Instant};

use serde_json::{json, Value};
use sha2::{Digest, Sha256};

use crate::browser::{fail, Failure};
use crate::machine::{told, FOLDER, IMAGE, NETWORK, NO_MACHINE};

/// Where the published files may come from: this repository's releases.
pub const RELEASES: &str = "https://github.com/Hologram-Technologies/Hologram/releases/download/";
/// The most the boot tar may be (it is about 15 MB), the packed disk (a release asset is at most 2 GiB) and the disk.
const BOOT_MOST: u64 = 64 << 20;
const PACKED_MOST: u64 = 2 << 30;
const DISK_MOST: u64 = 16 << 30;

/// One file the manifest names: where, how many bytes, and their SHA-256 (hex).
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Asset {
    pub url: String,
    pub bytes: u64,
    pub sha256: String,
}

/// The manifest, as machine/debian-base.json gives it, checked.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Manifest {
    pub base: String,
    pub kernel: String,
    pub initrd: String,
    pub disk: String,
    pub boot: Asset,
    /// The boot tar's paths, the system's own kernel and first files, and the line it starts with.
    pub vmlinuz: PathBuf,
    pub first: PathBuf,
    pub line: String,
    pub packed: Asset,
    /// The disk once unpacked.
    pub unpacked: (u64, String),
}

fn refused(message: impl Into<String>) -> Failure {
    fail("machine.call", message)
}

/// A κ as hologram-hv names one: `blake3:` and 64 lowercase hex digits.
pub fn is_kappa(s: &str) -> bool {
    s.strip_prefix("blake3:").is_some_and(|h| h.len() == 64 && h.bytes().all(|b| b.is_ascii_digit() || (b'a'..=b'f').contains(&b)))
}

fn is_sha256(s: &str) -> bool {
    s.len() == 64 && s.bytes().all(|b| b.is_ascii_digit() || (b'a'..=b'f').contains(&b))
}

/// A path inside the boot tar: relative, with no `..`.
fn inside(s: &str) -> Option<PathBuf> {
    let p = PathBuf::from(s);
    (!s.is_empty() && p.components().all(|c| matches!(c, Component::Normal(_)))).then_some(p)
}

fn file_of(v: &Value, what: &str, most: u64) -> Result<Asset, Failure> {
    let url = v.get("url").and_then(Value::as_str).ok_or_else(|| refused(format!("files.{what} has no url")))?;
    if !url.starts_with(RELEASES) || url.contains("..") || url.contains('?') || url.contains('#') {
        return Err(refused(format!("files.{what} is not a release asset of Hologram's repository: {url}")));
    }
    let bytes = v.get("bytes").and_then(Value::as_u64).filter(|n| *n > 0 && *n <= most).ok_or_else(|| refused(format!("files.{what} names no size up to {most} bytes")))?;
    let sha256 = v.get("sha256").and_then(Value::as_str).filter(|s| is_sha256(s)).ok_or_else(|| refused(format!("files.{what} names no SHA-256")))?;
    Ok(Asset { url: url.to_string(), bytes, sha256: sha256.to_string() })
}

/// The manifest the page handed over, each name and limit checked; refused as machine.call where it is not one.
pub fn manifest(v: &Value) -> Result<Manifest, Failure> {
    let kappa = |at: &[&str]| -> Result<String, Failure> {
        let mut x = v;
        for k in at {
            x = x.get(k).unwrap_or(&Value::Null);
        }
        x.as_str().filter(|s| is_kappa(s)).map(str::to_string).ok_or_else(|| refused(format!("the manifest's {} is not a κ", at.join("."))))
    };
    let files = v.get("files").unwrap_or(&Value::Null);
    let boot = files.get("boot").unwrap_or(&Value::Null);
    let disk = files.get("disk").unwrap_or(&Value::Null);
    let holds = |k: &str| boot.get("holds").and_then(|h| h.get(k)).and_then(Value::as_str).and_then(inside).ok_or_else(|| refused(format!("files.boot.holds.{k} is not a path inside the tar")));
    let unpacked = disk.get("unpacked").unwrap_or(&Value::Null);
    Ok(Manifest {
        base: kappa(&["base"])?,
        kernel: kappa(&["parts", "kernel"])?,
        initrd: kappa(&["parts", "initrd"])?,
        disk: kappa(&["parts", "disk"])?,
        boot: file_of(boot, "boot", BOOT_MOST)?,
        vmlinuz: holds("vmlinuz")?,
        first: holds("initrd")?,
        line: v.get("line").and_then(Value::as_str).map(str::to_string).ok_or(refused("the manifest names no start line"))?,
        packed: file_of(disk, "disk", PACKED_MOST)?,
        unpacked: (
            unpacked.get("bytes").and_then(Value::as_u64).filter(|n| *n > 0 && *n <= DISK_MOST).ok_or_else(|| refused("files.disk.unpacked names no size"))?,
            unpacked.get("sha256").and_then(Value::as_str).filter(|s| is_sha256(s)).map(str::to_string).ok_or_else(|| refused("files.disk.unpacked names no SHA-256"))?,
        ),
    })
}

/// Bytes read through: counted, hashed, held to at most `most`, and told to `tick` as they pass.
pub struct Counted<R, F: FnMut(u64)> {
    inner: R,
    sha: Sha256,
    done: u64,
    most: u64,
    tick: F,
}

impl<R: Read, F: FnMut(u64)> Counted<R, F> {
    pub fn new(inner: R, most: u64, tick: F) -> Self {
        Self { inner, sha: Sha256::new(), done: 0, most, tick }
    }

    /// How many bytes passed and their SHA-256 (hex).
    pub fn finish(self) -> (u64, String) {
        (self.done, hex(&self.sha.finalize()))
    }
}

impl<R: Read, F: FnMut(u64)> Read for Counted<R, F> {
    fn read(&mut self, buf: &mut [u8]) -> io::Result<usize> {
        let n = self.inner.read(buf)?;
        self.done += n as u64;
        if self.done > self.most {
            return Err(io::Error::new(io::ErrorKind::InvalidData, format!("more than the {} bytes named", self.most)));
        }
        self.sha.update(&buf[..n]);
        (self.tick)(self.done);
        Ok(n)
    }
}

fn hex(b: &[u8]) -> String {
    b.iter().map(|x| format!("{x:02x}")).collect()
}

/// The early answer for a file: its length and SHA-256 as the manifest names them.
pub fn check(what: &str, got: (u64, String), want: (u64, &str)) -> Result<(), Failure> {
    if got.0 != want.0 {
        return Err(told(IMAGE, NO_MACHINE, format!("{what} is {} bytes, not the {} the manifest names", got.0, want.0)));
    }
    if got.1 != want.1 {
        return Err(told(IMAGE, NO_MACHINE, format!("{what} has SHA-256 {}, not the manifest's {}", got.1, want.1)));
    }
    Ok(())
}

/// The map from a published base to the base this app's import made of it: machines/bases.json.
pub fn local_of(dir: &Path, published: &str) -> Option<String> {
    let map: BTreeMap<String, String> = serde_json::from_slice(&fs::read(dir.join("bases.json")).ok()?).ok()?;
    map.get(published).cloned()
}

fn remember(dir: &Path, published: &str, local: &str) -> Result<(), Failure> {
    let path = dir.join("bases.json");
    let mut map: BTreeMap<String, String> = fs::read(&path).ok().and_then(|b| serde_json::from_slice(&b).ok()).unwrap_or_default();
    map.insert(published.to_string(), local.to_string());
    let tmp = path.with_extension("json.part");
    fs::write(&tmp, serde_json::to_vec_pretty(&map).unwrap()).and_then(|_| fs::rename(&tmp, &path)).map_err(|e| told(FOLDER, NO_MACHINE, format!("{}: {e}", path.display())))
}

/// Progress told to the page at most ten times a second, and always at a stage's end.
pub struct Progress<'a> {
    say: &'a dyn Fn(Value),
    last: Instant,
}

impl<'a> Progress<'a> {
    pub fn new(say: &'a dyn Fn(Value)) -> Self {
        Self { say, last: Instant::now() - Duration::from_secs(1) }
    }

    pub fn tell(&mut self, stage: &str, done: u64, total: u64) {
        if done >= total || self.last.elapsed() >= Duration::from_millis(100) {
            self.last = Instant::now();
            (self.say)(json!({ "stage": stage, "done": done, "total": total }));
        }
    }
}

/// One prepare at a time: a second asks after the first has finished, and finds its answer.
static ONE: Mutex<()> = Mutex::new(());

fn failed<E: std::fmt::Display>(code: (&'static str, u64), what: &'static str) -> impl Fn(E) -> Failure {
    move |e| told(code, NO_MACHINE, format!("{what}: {e}"))
}

fn get(url: &str) -> Result<impl Read, Failure> {
    // ring, the provider that builds with cc alone; rustls marks it deprecated for lacking post-quantum key exchange.
    #[allow(deprecated)]
    let _ = rustls::crypto::ring::default_provider().install_default();
    let response = ureq::get(url).call().map_err(failed(NETWORK, "fetch"))?;
    Ok(response.into_body().into_reader())
}

/// Makes the published base `m` ready in `dir` (the machines folder) and gives { base, local, fresh }: `local` is the
/// base this app's import made, which a wake by `base` opens. Already ready, it answers at once.
#[cfg(all(any(target_os = "linux", windows), target_arch = "x86_64"))]
pub fn prepare(dir: &Path, m: &Manifest, say: &dyn Fn(Value)) -> Result<Value, Failure> {
    let _one = ONE.lock().unwrap_or_else(|e| e.into_inner());
    let store = dir.join("store");
    let image = dir.join("image").join(m.base.trim_start_matches("blake3:"));
    let disk = image.join("disk.img");
    if let Some(local) = local_of(dir, &m.base) {
        let held = hologram_hv::base::load_base(&store, &label(&local)?).is_ok() && fs::metadata(&disk).map(|d| d.len()).ok() == Some(m.unpacked.0);
        if held {
            return Ok(json!({ "base": m.base, "local": local, "fresh": false }));
        }
    }
    let mut progress = Progress::new(say);
    fs::create_dir_all(&image).map_err(failed(FOLDER, "image folder"))?;

    // The boot files: a tar of about 15 MB, held whole, checked, then unpacked (tar refuses a path outside its folder).
    let boot_dir = image.join("boot");
    let total = m.boot.bytes;
    let mut reader = Counted::new(get(&m.boot.url)?, total, |n| progress.tell("boot", n, total));
    let mut tar = Vec::with_capacity(total as usize);
    reader.read_to_end(&mut tar).map_err(failed(NETWORK, "boot files"))?;
    check("the boot files", reader.finish(), (m.boot.bytes, &m.boot.sha256))?;
    let _ = fs::remove_dir_all(&boot_dir);
    tar::Archive::new(&tar[..]).unpack(&boot_dir).map_err(failed(FOLDER, "unpack the boot files"))?;

    // The disk: unpacked from zstd as it arrives, both sides counted and hashed, then put in place by rename.
    let total = m.packed.bytes;
    let mut progress = Progress::new(say);
    let packed = Counted::new(get(&m.packed.url)?, PACKED_MOST.min(total), |n| progress.tell("disk", n, total));
    let decoder = zstd::stream::read::Decoder::new(packed).map_err(failed(FOLDER, "zstd"))?;
    let mut unpacked = Counted::new(decoder, m.unpacked.0, |_| {});
    let part = image.join("disk.img.part");
    let mut out = BufWriter::with_capacity(1 << 20, File::create(&part).map_err(failed(FOLDER, "disk file"))?);
    let written = io::copy(&mut unpacked, &mut out).and_then(|_| out.flush());
    written.map_err(|e| (fs::remove_file(&part).ok(), failed(FOLDER, "unpack the disk")(e)).1)?; // no half disk stays
    drop(out);
    let decoder = {
        let Counted { inner, sha, done, .. } = unpacked;
        check("the unpacked disk", (done, hex(&sha.finalize())), (m.unpacked.0, &m.unpacked.1))?;
        inner
    };
    check("the packed disk", decoder.finish().into_inner().finish(), (m.packed.bytes, &m.packed.sha256))?;
    fs::rename(&part, &disk).map_err(failed(FOLDER, "disk file"))?;

    // hologram-hv's import decides: the parts it gives must be the ones the manifest names.
    say(json!({ "stage": "import", "done": 0, "total": 1 }));
    let (local, base) = hologram_hv::base::import_own(&store, &boot_dir.join(&m.vmlinuz), &boot_dir.join(&m.first), &m.line, &disk)
        .map_err(|e| told(IMAGE, NO_MACHINE, format!("import: {e}")))?;
    for (what, got, want) in [("record", local.to_string(), &m.base), ("kernel", base.kernel.to_string(), &m.kernel), ("initrd", base.initrd.to_string(), &m.initrd), ("disk", base.disk.to_string(), &m.disk)] {
        if &got != want {
            return Err(told(IMAGE, NO_MACHINE, format!("the image's {what} imports as {got}, not the manifest's {want}: it is not used")));
        }
    }
    let local = local.to_string();
    remember(dir, &m.base, &local)?;
    say(json!({ "stage": "import", "done": 1, "total": 1 }));
    Ok(json!({ "base": m.base, "local": local, "fresh": true }))
}

#[cfg(all(any(target_os = "linux", windows), target_arch = "x86_64"))]
fn label(s: &str) -> Result<hologram_hv::Snapshot, Failure> {
    hologram_hv::Snapshot::from_bytes(s.as_bytes()).map_err(|_| refused(format!("{s} is not a κ")))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn published() -> Value {
        serde_json::from_str(include_str!("../fixtures/native-base.json")).unwrap()
    }

    #[test]
    fn the_published_manifest_reads() {
        let m = manifest(&published()).unwrap();
        assert_eq!(m.base, "blake3:1a0b8a375299b9b6bc3eb3ecc217d05a50aeec4881f46e2f47f8f0548d78af54");
        assert_eq!((m.first, m.line.as_str()), (PathBuf::from("initrd"), "root=/dev/vda rw quiet"));
        assert_eq!(m.unpacked.0, 1_610_612_736);
        assert!(m.packed.url.starts_with(RELEASES));
    }

    #[test]
    fn a_file_from_anywhere_else_is_refused() {
        let mut v = published();
        v["files"]["disk"]["url"] = json!("https://example.com/disk.img.zst");
        assert_eq!(manifest(&v).unwrap_err().code, "machine.call");
        let mut v = published();
        v["files"]["boot"]["url"] = json!(format!("{RELEASES}../../other/x.tar"));
        assert!(manifest(&v).is_err());
    }

    #[test]
    fn a_path_out_of_the_tar_or_a_bad_name_is_refused() {
        let mut v = published();
        v["files"]["boot"]["holds"]["initrd"] = json!("../initrd");
        assert!(manifest(&v).is_err());
        let mut v = published();
        v["files"]["boot"]["holds"]["vmlinuz"] = json!("/vmlinuz");
        assert!(manifest(&v).is_err());
        let mut v = published();
        v["parts"]["disk"] = json!("blake3:XYZ");
        assert!(manifest(&v).is_err());
    }

    #[test]
    fn counted_bytes_are_held_to_their_size_and_hash() {
        let mut seen = 0;
        let mut r = Counted::new(&b"abc"[..], 3, |n| seen = n);
        let mut out = Vec::new();
        r.read_to_end(&mut out).unwrap();
        let got = r.finish();
        assert_eq!(seen, 3);
        assert_eq!(got, (3, "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad".to_string()));
        assert!(check("x", got.clone(), (3, "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad")).is_ok());
        assert!(check("x", got, (4, "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad")).is_err());
        let mut over = Counted::new(&b"abcd"[..], 3, |_| {});
        assert!(over.read_to_end(&mut Vec::new()).is_err());
    }

    #[test]
    fn the_map_from_published_to_local_is_kept() {
        let dir = std::env::temp_dir().join(format!("hv-bases-{}", std::process::id()));
        fs::create_dir_all(&dir).unwrap();
        assert_eq!(local_of(&dir, "blake3:a"), None);
        remember(&dir, "blake3:a", "blake3:b").unwrap();
        assert_eq!(local_of(&dir, "blake3:a").as_deref(), Some("blake3:b"));
        fs::remove_dir_all(&dir).unwrap();
    }
}
