//! κ addressing: every piece of a machine is named by the BLAKE3 label of its bytes, as the tab's store names them
//! (`labelOf` in shell/store.mjs: `blake3:<hex>`), and kept once in a store folder under that name.
//!
//! A snapshot is a manifest: the machine's CPU and device state, then the label of each 1 MiB piece of its memory
//! and of its disk overlay. Pieces are immutable, so a sleep writes only pieces the store does not hold (the pages
//! changed since the wake, and only those whose bytes are new), a wake maps held pieces copy-on-write and nothing is
//! ever overwritten in place. Two machines, or two sleeps, that share bytes share pieces; a published manifest (a
//! machine booted once, its agent up) makes every first wake a restore rather than a boot.
//!
//! hologram-compute's `PieceTree` (hologram-space) chains the same 1 MiB pieces into one BLAKE3 tree, but a piece's
//! chaining value depends on its position, so equal pieces at two offsets are two names there; here a piece is named
//! by its bytes alone, which is what sharing needs. The manifest's own label names the whole machine.

use std::fs::{self, File};
use std::io::{self, Write};
use std::path::{Path, PathBuf};

pub const PIECE: usize = 1 << 20;
pub type Label = [u8; 32];

pub fn label(bytes: &[u8]) -> Label {
    *blake3::hash(bytes).as_bytes()
}

pub fn hex(l: &Label) -> String {
    l.iter().map(|b| format!("{b:02x}")).collect()
}

pub fn text(l: &Label) -> String {
    format!("blake3:{}", hex(l))
}

pub fn parse(s: &str) -> Option<Label> {
    let h = s.strip_prefix("blake3:").unwrap_or(s);
    if h.len() != 64 {
        return None;
    }
    let mut out = [0u8; 32];
    for (i, b) in out.iter_mut().enumerate() {
        *b = u8::from_str_radix(&h[2 * i..2 * i + 2], 16).ok()?;
    }
    Some(out)
}

/// The label of a piece of zeros, which is never stored: a zero piece is no piece.
pub fn zero_label() -> Label {
    static Z: std::sync::OnceLock<Label> = std::sync::OnceLock::new();
    *Z.get_or_init(|| label(&vec![0u8; PIECE]))
}

/// A folder of pieces, each a file named by its label's hex.
#[derive(Debug)]
pub struct Store {
    dir: PathBuf,
    /// Pieces written under temporary names, made durable and named together by `commit`.
    pending: std::sync::Mutex<Vec<(PathBuf, PathBuf)>>,
}

impl Store {
    pub fn open(dir: &Path) -> io::Result<Store> {
        fs::create_dir_all(dir)?;
        Ok(Store { dir: dir.to_path_buf(), pending: Default::default() })
    }

    pub fn dir(&self) -> &Path {
        &self.dir
    }

    pub fn path(&self, l: &Label) -> PathBuf {
        self.dir.join(hex(l))
    }

    pub fn has(&self, l: &Label) -> bool {
        self.path(l).exists()
    }

    /// Keeps `bytes` under `l` (their label, computed by the caller) unless the store has it, or will at the next
    /// `commit`. Gives whether it wrote.
    pub fn put_labelled(&self, l: &Label, bytes: &[u8]) -> io::Result<bool> {
        let p = self.path(l);
        if p.exists() {
            return Ok(false);
        }
        let tmp = self.dir.join(format!(".{}.{}", hex(l), std::process::id()));
        let mut pending = self.pending.lock().map_err(|_| io::Error::other("store lock"))?;
        if pending.iter().any(|(_, f)| *f == p) {
            return Ok(false);
        }
        File::create(&tmp)?.write_all(bytes)?;
        pending.push((tmp, p));
        Ok(true)
    }

    pub fn put(&self, bytes: &[u8]) -> io::Result<Label> {
        let l = label(bytes);
        self.put_labelled(&l, bytes)?;
        Ok(l)
    }

    /// Makes every piece written since the last commit durable, then gives each its name: one flush of the store's
    /// file system for them all, never a name for bytes that might not be there after a crash.
    pub fn commit(&self) -> io::Result<()> {
        let pending: Vec<_> = std::mem::take(&mut *self.pending.lock().map_err(|_| io::Error::other("store lock"))?);
        if pending.is_empty() {
            return Ok(());
        }
        self.sync()?;
        for (tmp, name) in &pending {
            fs::rename(tmp, name)?;
        }
        self.sync()
    }

    #[cfg(target_os = "linux")]
    fn sync(&self) -> io::Result<()> {
        use std::os::fd::AsRawFd;
        let d = File::open(&self.dir)?;
        // SAFETY: syncfs on a directory fd this function owns.
        if unsafe { libc::syncfs(d.as_raw_fd()) } != 0 {
            return Err(io::Error::last_os_error());
        }
        Ok(())
    }

    #[cfg(not(target_os = "linux"))]
    fn sync(&self) -> io::Result<()> {
        for (tmp, _) in self.pending.lock().map_err(|_| io::Error::other("store lock"))?.iter() {
            File::open(tmp)?.sync_all()?;
        }
        Ok(())
    }

    /// Reads a piece and holds it to its label: a store whose bytes changed is refused, not used.
    pub fn get(&self, l: &Label) -> io::Result<Vec<u8>> {
        let b = fs::read(self.path(l))?;
        if label(&b) != *l {
            return Err(io::Error::new(io::ErrorKind::InvalidData, format!("{} does not hold the bytes it names", text(l))));
        }
        Ok(b)
    }
}

/// Labels many pieces at once, across the CPU's cores.
pub fn label_all(pieces: &[&[u8]]) -> Vec<Label> {
    let threads = std::thread::available_parallelism().map(|n| n.get()).unwrap_or(1).min(16).max(1);
    let per = pieces.len().div_ceil(threads).max(1);
    let mut out = vec![[0u8; 32]; pieces.len()];
    std::thread::scope(|s| {
        for (chunk, dst) in pieces.chunks(per).zip(out.chunks_mut(per)) {
            s.spawn(move || {
                for (p, d) in chunk.iter().zip(dst.iter_mut()) {
                    *d = label(p);
                }
            });
        }
    });
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn labels_match_the_tab() {
        // shell/store.mjs labelOf(new Uint8Array(0)): BLAKE3 of nothing.
        assert_eq!(text(&label(b"")), "blake3:af1349b9f5f9a1a6a0404dea36dcc9499bcb25c9adc112b7cc9a93cae41f3262");
        let l = label(b"hologram");
        assert_eq!(parse(&text(&l)), Some(l));
    }

    #[test]
    fn store_dedups_and_verifies() {
        let dir = std::env::temp_dir().join(format!("holo-kappa-{}", std::process::id()));
        let s = Store::open(&dir).unwrap();
        let l = s.put(b"piece").unwrap();
        assert!(!s.put_labelled(&l, b"piece").unwrap());
        assert!(!s.has(&l));
        s.commit().unwrap();
        assert!(s.has(&l));
        assert_eq!(s.get(&l).unwrap(), b"piece");
        fs::write(s.path(&l), b"other").unwrap();
        assert!(s.get(&l).is_err());
        let _ = fs::remove_dir_all(&dir);
    }
}
