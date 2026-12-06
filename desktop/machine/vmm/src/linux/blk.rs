//! virtio-blk over a copy-on-write overlay: the published disk is only ever read; what the guest writes goes to an
//! overlay file of the same size, a 4 KiB block at a time, with a bitmap of the blocks it holds. A person's machine
//! costs what they changed.

use super::snap::{Reader, Writer};
use super::virtio::{Ctx, Device};
use crate::kappa::{self, Label, Store};
use std::collections::{BTreeMap, BTreeSet};
use std::fs::{File, OpenOptions};
use std::io::{self, Read, Write};
use std::os::unix::fs::FileExt;
use std::path::{Path, PathBuf};

const BLOCK: u64 = 4096;
const SECTOR: u64 = 512;
const VIRTIO_BLK_F_FLUSH: u64 = 1 << 9;
const T_IN: u32 = 0;
const T_OUT: u32 = 1;
const T_FLUSH: u32 = 4;
const T_GET_ID: u32 = 8;
const S_OK: u8 = 0;
const S_IOERR: u8 = 1;
const S_UNSUPP: u8 = 2;

pub struct Overlay {
    base: File,
    over: File,
    map: Vec<u64>,
    map_path: PathBuf,
    size: u64,
    changed: bool,
    /// 1 MiB pieces of the overlay written since they were last labelled, and the labels of the others.
    dirty: BTreeSet<u64>,
    labels: BTreeMap<u64, Label>,
}

impl Overlay {
    /// `base` read-only; the overlay and its map live in `dir` (made on first use, kept across sleeps).
    pub fn open(base: &Path, dir: &Path) -> io::Result<Overlay> {
        let base = File::open(base)?;
        let size = base.metadata()?.len();
        let over = OpenOptions::new().read(true).write(true).create(true).truncate(false).open(dir.join("disk.overlay"))?;
        if over.metadata()?.len() != size {
            over.set_len(size)?;
        }
        let blocks = size.div_ceil(BLOCK) as usize;
        let mut map = vec![0u64; blocks.div_ceil(64)];
        let map_path = dir.join("disk.map");
        if let Ok(mut f) = File::open(&map_path) {
            let mut b = Vec::new();
            f.read_to_end(&mut b)?;
            if b.len() == map.len() * 8 {
                for (i, w) in map.iter_mut().enumerate() {
                    *w = u64::from_le_bytes(b[i * 8..i * 8 + 8].try_into().unwrap_or([0; 8]));
                }
            }
        }
        Ok(Overlay { base, over, map, map_path, size, changed: false, dirty: BTreeSet::new(), labels: BTreeMap::new() })
    }

    /// Makes the overlay in `dir` from a manifest's pieces, when the machine wakes somewhere it has never run.
    pub fn materialize(dir: &Path, size: u64, map: &[u8], pieces: &[(u64, Label)], store: &Store) -> io::Result<()> {
        let path = dir.join("disk.overlay");
        let tmp = dir.join("disk.overlay.part");
        let f = File::create(&tmp)?;
        f.set_len(size)?;
        for (index, l) in pieces {
            let b = store.get(l)?;
            f.write_all_at(&b, index * kappa::PIECE as u64)?;
        }
        f.sync_all()?;
        std::fs::write(dir.join("disk.map"), map)?;
        std::fs::rename(&tmp, &path)?;
        Ok(())
    }

    /// The labels of the overlay's pieces (those holding any written block): the pieces written since the last
    /// call are read, labelled and stored; the others keep their labels. Gives the block map with them.
    pub fn pieces(&mut self, store: &Store) -> io::Result<(Vec<u8>, Vec<(u64, Label)>)> {
        let per = (kappa::PIECE as u64 / BLOCK) as usize;
        let mut out = Vec::new();
        let pieces = self.size.div_ceil(kappa::PIECE as u64);
        for p in 0..pieces {
            let first = p as usize * per;
            let any = (first..(first + per).min(self.map.len() * 64)).any(|b| self.map[b / 64] & (1 << (b % 64)) != 0);
            if !any {
                continue;
            }
            let l = match (self.dirty.contains(&p), self.labels.get(&p)) {
                (false, Some(l)) => *l,
                _ => {
                    let mut b = vec![0u8; kappa::PIECE];
                    let n = self.over.read_at(&mut b, p * kappa::PIECE as u64)?;
                    b.truncate(n.max(0));
                    b.resize(kappa::PIECE, 0);
                    let l = store.put(&b)?;
                    self.labels.insert(p, l);
                    l
                }
            };
            out.push((p, l));
        }
        self.dirty.clear();
        let mut map = Vec::with_capacity(self.map.len() * 8);
        for w in &self.map {
            map.extend_from_slice(&w.to_le_bytes());
        }
        Ok((map, out))
    }

    /// The labels a wake found the overlay's pieces under.
    pub fn set_labels(&mut self, pieces: &[(u64, Label)]) {
        self.labels = pieces.iter().copied().collect();
        self.dirty.clear();
    }

    fn has(&self, block: u64) -> bool {
        self.map[(block / 64) as usize] & (1 << (block % 64)) != 0
    }

    fn mark(&mut self, block: u64) {
        self.map[(block / 64) as usize] |= 1 << (block % 64);
        self.dirty.insert(block * BLOCK / kappa::PIECE as u64);
        self.changed = true;
    }

    /// Makes the overlay and its map durable.
    pub fn flush(&mut self) -> io::Result<()> {
        self.over.sync_data()?;
        if self.changed {
            let mut b = Vec::with_capacity(self.map.len() * 8);
            for w in &self.map {
                b.extend_from_slice(&w.to_le_bytes());
            }
            let tmp = self.map_path.with_extension("map.part");
            let mut f = File::create(&tmp)?;
            f.write_all(&b)?;
            f.sync_all()?;
            std::fs::rename(&tmp, &self.map_path)?;
            self.changed = false;
        }
        Ok(())
    }

    /// Reads [offset, offset + n) into guest memory at `addr`, each run of blocks from where it lives.
    fn read(&self, mem: &super::mem::GuestMem, addr: u64, offset: u64, n: u64) -> io::Result<()> {
        let mut at = 0;
        while at < n {
            let pos = offset + at;
            let block = pos / BLOCK;
            let over = self.has(block);
            // Extend the run while blocks come from the same file.
            let mut end = ((block + 1) * BLOCK).min(offset + n);
            while end < offset + n && self.has(end / BLOCK) == over {
                end = ((end / BLOCK + 1) * BLOCK).min(offset + n);
            }
            let len = (end - pos) as usize;
            let file = if over { &self.over } else { &self.base };
            let mut done = 0;
            while done < len {
                let r = mem.pread_into(file, addr + at + done as u64, len - done, pos + done as u64)?;
                if r == 0 {
                    return Err(io::Error::new(io::ErrorKind::UnexpectedEof, "read past the disk's end"));
                }
                done += r;
            }
            at += len as u64;
        }
        Ok(())
    }

    fn write(&mut self, mem: &super::mem::GuestMem, addr: u64, offset: u64, n: u64) -> io::Result<()> {
        let mut at = 0;
        while at < n {
            let pos = offset + at;
            let block = pos / BLOCK;
            let start = block * BLOCK;
            let end = ((block + 1) * BLOCK).min(offset + n);
            let partial = pos != start || end != (block + 1) * BLOCK;
            if partial && !self.has(block) {
                // First write to this block, and not all of it: the block's base bytes come over first.
                let mut b = vec![0u8; BLOCK.min(self.size - start) as usize];
                self.base.read_exact_at(&mut b, start)?;
                self.over.write_all_at(&b, start)?;
            }
            let len = (end - pos) as usize;
            let mut done = 0;
            while done < len {
                let w = mem.pwrite_from(&self.over, addr + at + done as u64, len - done, pos + done as u64)?;
                if w == 0 {
                    return Err(io::Error::new(io::ErrorKind::WriteZero, "overlay write"));
                }
                done += w;
            }
            self.mark(block);
            at += len as u64;
        }
        Ok(())
    }
}

pub struct Blk {
    pub disk: Overlay,
}

impl Blk {
    pub fn new(disk: Overlay) -> Blk {
        Blk { disk }
    }

    pub fn flush(&mut self) -> io::Result<()> {
        self.disk.flush()
    }

    fn request(&mut self, ctx: &mut Ctx, chain: &super::virtio::Chain) -> io::Result<(u8, u32)> {
        let mem = ctx.mem;
        let first = chain.descs.first().ok_or_else(|| io::Error::other("empty request"))?;
        let kind = mem.read_u32(first.addr)?;
        let sector = mem.read_u64(first.addr + 8)?;
        // Data descriptors: everything after the header and before the status byte.
        let data: Vec<_> = chain.descs[1..chain.descs.len().saturating_sub(1)].to_vec();
        let mut offset = sector * SECTOR;
        let mut written = 0u32;
        match kind {
            T_IN | T_OUT => {
                for d in &data {
                    if offset + d.len as u64 > self.disk.size {
                        return Ok((S_IOERR, written));
                    }
                    if kind == T_IN {
                        self.disk.read(mem, d.addr, offset, d.len as u64)?;
                        written += d.len;
                    } else {
                        self.disk.write(mem, d.addr, offset, d.len as u64)?;
                    }
                    offset += d.len as u64;
                }
                Ok((S_OK, written))
            }
            T_FLUSH => {
                self.disk.flush()?;
                Ok((S_OK, 0))
            }
            T_GET_ID => {
                let id = b"hologram-disk\0\0\0\0\0\0\0";
                if let Some(d) = data.first() {
                    let n = (d.len as usize).min(id.len());
                    mem.write(d.addr, &id[..n])?;
                    written += n as u32;
                }
                Ok((S_OK, written))
            }
            _ => Ok((S_UNSUPP, 0)),
        }
    }
}

impl Device for Blk {
    fn id(&self) -> u16 {
        2
    }
    fn features(&self) -> u64 {
        VIRTIO_BLK_F_FLUSH
    }
    fn queue_sizes(&self) -> &'static [u16] {
        &[256]
    }
    fn read_config(&self, offset: u64, data: &mut [u8]) {
        let mut c = [0u8; 64];
        c[0..8].copy_from_slice(&(self.disk.size / SECTOR).to_le_bytes());
        for (i, b) in data.iter_mut().enumerate() {
            *b = *c.get(offset as usize + i).unwrap_or(&0);
        }
    }
    fn notify(&mut self, q: usize, ctx: &mut Ctx) {
        let mut any = false;
        loop {
            let chain = match ctx.queues[q].pop(ctx.mem) {
                Ok(Some(c)) => c,
                _ => break,
            };
            let (status, written) = self.request(ctx, &chain).unwrap_or((S_IOERR, 0));
            if let Some(last) = chain.descs.last() {
                let _ = ctx.mem.write(last.addr, &[status]);
            }
            let _ = ctx.queues[q].add_used(ctx.mem, chain.head, written + 1);
            any = true;
        }
        if any {
            ctx.interrupt(q);
        }
    }
    fn quiesce(&mut self) -> io::Result<()> {
        self.disk.flush()
    }
    fn as_any(&mut self) -> &mut dyn std::any::Any {
        self
    }
    fn save(&self, _w: &mut Writer) {}
    fn load(&mut self, _r: &mut Reader) -> io::Result<()> {
        Ok(())
    }
}
