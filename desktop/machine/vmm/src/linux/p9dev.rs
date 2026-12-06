//! virtio-9p: the guest's /workspace, served from one host folder by the `p9` crate's 9P2000.L server.
//!
//! The server walks names with `openat(..., O_NOFOLLOW)` but does not itself stop `..` at its root; the monitor's
//! Landlock ruleset (sandbox.rs) is what confines it: the process can reach no host file outside the folder, the
//! disk it reads and its own state, whatever the guest asks.
//!
//! Across a sleep: the server's fids are open host files and cannot be saved, so the device keeps, from the 9P
//! traffic itself, each fid's path from the root and how it was opened. The snapshot carries that table, and a wake
//! replays it (version, attach, walk, open) into a fresh server, so the guest's mount goes on as it was.

use super::snap::{Reader, Writer};
use super::virtio::{Ctx, Device};
use std::any::Any;
use std::collections::BTreeMap;
use std::io::{self, Cursor};
use std::path::{Path, PathBuf};

const VIRTIO_9P_MOUNT_TAG: u64 = 1;
pub const TAG: &str = "workspace";

const RLERROR: u8 = 7;
const TLOPEN: u8 = 12;
const TLCREATE: u8 = 14;
const TRENAME: u8 = 20;
const TRENAMEAT: u8 = 74;
const TVERSION: u8 = 100;
const TATTACH: u8 = 104;
const TWALK: u8 = 110;
const TCLUNK: u8 = 120;
const TREMOVE: u8 = 122;

#[derive(Clone, Default)]
struct Fid {
    path: Vec<Vec<u8>>,
    open: Option<u32>,
    /// The attach message that made this fid a root, kept whole to replay.
    attach: Option<Vec<u8>>,
}

pub struct P9 {
    root: PathBuf,
    server: p9::Server,
    version: Option<Vec<u8>>,
    fids: BTreeMap<u32, Fid>,
}

struct Msg<'a> {
    b: &'a [u8],
    at: usize,
}

impl<'a> Msg<'a> {
    fn new(b: &'a [u8]) -> Msg<'a> {
        Msg { b, at: 7 }
    }
    fn u16(&mut self) -> Option<u16> {
        let v = u16::from_le_bytes(self.b.get(self.at..self.at + 2)?.try_into().ok()?);
        self.at += 2;
        Some(v)
    }
    fn u32(&mut self) -> Option<u32> {
        let v = u32::from_le_bytes(self.b.get(self.at..self.at + 4)?.try_into().ok()?);
        self.at += 4;
        Some(v)
    }
    fn s(&mut self) -> Option<Vec<u8>> {
        let n = self.u16()? as usize;
        let v = self.b.get(self.at..self.at + n)?.to_vec();
        self.at += n;
        Some(v)
    }
}

fn message(kind: u8, body: &[u8]) -> Vec<u8> {
    let mut m = Vec::with_capacity(7 + body.len());
    m.extend_from_slice(&((7 + body.len()) as u32).to_le_bytes());
    m.push(kind);
    m.extend_from_slice(&0u16.to_le_bytes());
    m.extend_from_slice(body);
    m
}

fn string(out: &mut Vec<u8>, s: &[u8]) {
    out.extend_from_slice(&(s.len() as u16).to_le_bytes());
    out.extend_from_slice(s);
}

impl P9 {
    pub fn new(root: &Path) -> io::Result<P9> {
        let server = p9::Server::new(root, Default::default(), Default::default())?;
        Ok(P9 { root: root.to_path_buf(), server, version: None, fids: BTreeMap::new() })
    }

    fn rename_prefix(&mut self, from: &[Vec<u8>], to: &[Vec<u8>]) {
        for f in self.fids.values_mut() {
            if f.path.len() >= from.len() && f.path[..from.len()] == *from {
                let mut p = to.to_vec();
                p.extend_from_slice(&f.path[from.len()..]);
                f.path = p;
            }
        }
    }

    /// Keeps the fid table in step with one request and its reply.
    fn track(&mut self, req: &[u8], reply: &[u8]) {
        if req.len() < 7 || reply.len() < 7 || reply[4] == RLERROR {
            return;
        }
        let mut m = Msg::new(req);
        match req[4] {
            TVERSION => {
                self.fids.clear();
                self.version = Some(req.to_vec());
            }
            TATTACH => {
                if let Some(fid) = m.u32() {
                    self.fids.insert(fid, Fid { path: Vec::new(), open: None, attach: Some(req.to_vec()) });
                }
            }
            TWALK => {
                let (Some(fid), Some(newfid), Some(n)) = (m.u32(), m.u32(), m.u16()) else { return };
                let mut names = Vec::new();
                for _ in 0..n {
                    match m.s() {
                        Some(s) => names.push(s),
                        None => return,
                    }
                }
                // Rwalk: nwqid[2]; the new fid exists only when every name was walked.
                let walked = u16::from_le_bytes([reply[7], *reply.get(8).unwrap_or(&0)]);
                if walked != n {
                    return;
                }
                if let Some(base) = self.fids.get(&fid).cloned() {
                    let mut path = base.path;
                    path.extend(names);
                    self.fids.insert(newfid, Fid { path, open: None, attach: None });
                }
            }
            TLOPEN => {
                if let (Some(fid), Some(flags)) = (m.u32(), m.u32()) {
                    if let Some(f) = self.fids.get_mut(&fid) {
                        f.open = Some(flags);
                    }
                }
            }
            TLCREATE => {
                if let (Some(fid), Some(name), Some(flags)) = (m.u32(), m.s(), m.u32()) {
                    if let Some(f) = self.fids.get_mut(&fid) {
                        f.path.push(name);
                        f.open = Some(flags & !((libc::O_CREAT | libc::O_EXCL | libc::O_TRUNC) as u32));
                    }
                }
            }
            TRENAME => {
                if let (Some(fid), Some(dfid), Some(name)) = (m.u32(), m.u32(), m.s()) {
                    if let (Some(from), Some(dir)) = (self.fids.get(&fid).map(|f| f.path.clone()), self.fids.get(&dfid).map(|f| f.path.clone())) {
                        let mut to = dir;
                        to.push(name);
                        self.rename_prefix(&from, &to);
                    }
                }
            }
            TRENAMEAT => {
                if let (Some(ofid), Some(oname), Some(nfid), Some(nname)) = (m.u32(), m.s(), m.u32(), m.s()) {
                    if let (Some(mut from), Some(mut to)) = (self.fids.get(&ofid).map(|f| f.path.clone()), self.fids.get(&nfid).map(|f| f.path.clone())) {
                        from.push(oname);
                        to.push(nname);
                        self.rename_prefix(&from, &to);
                    }
                }
            }
            TCLUNK | TREMOVE => {
                if let Some(fid) = m.u32() {
                    self.fids.remove(&fid);
                }
            }
            _ => {}
        }
    }

    fn send(&mut self, msg: &[u8]) {
        let mut reply = Vec::new();
        let _ = self.server.handle_message(&mut Cursor::new(msg.to_vec()), &mut reply);
    }

    /// Rebuilds the server's fids from the table: a fresh server, then version, attach, walks and opens.
    fn replay(&mut self) -> io::Result<()> {
        self.server = p9::Server::new(self.root.as_path(), Default::default(), Default::default())?;
        if let Some(v) = self.version.clone() {
            self.send(&v);
        }
        let fids = self.fids.clone();
        let roots: Vec<(u32, Vec<u8>)> = fids.iter().filter_map(|(id, f)| f.attach.clone().map(|a| (*id, a))).collect();
        let Some(root_fid) = roots.first().map(|r| r.0) else { return Ok(()) };
        for (_, a) in &roots {
            self.send(a);
        }
        for (id, f) in &fids {
            if f.attach.is_none() {
                let mut body = Vec::new();
                body.extend_from_slice(&root_fid.to_le_bytes());
                body.extend_from_slice(&id.to_le_bytes());
                body.extend_from_slice(&(f.path.len() as u16).to_le_bytes());
                for n in &f.path {
                    string(&mut body, n);
                }
                self.send(&message(TWALK, &body));
            }
            if let Some(flags) = f.open {
                let mut body = id.to_le_bytes().to_vec();
                body.extend_from_slice(&flags.to_le_bytes());
                self.send(&message(TLOPEN, &body));
            }
        }
        Ok(())
    }
}

impl Device for P9 {
    fn id(&self) -> u16 {
        9
    }
    fn features(&self) -> u64 {
        VIRTIO_9P_MOUNT_TAG
    }
    fn queue_sizes(&self) -> &'static [u16] {
        &[128]
    }
    fn read_config(&self, offset: u64, data: &mut [u8]) {
        let mut c = Vec::with_capacity(2 + TAG.len());
        c.extend_from_slice(&(TAG.len() as u16).to_le_bytes());
        c.extend_from_slice(TAG.as_bytes());
        for (i, b) in data.iter_mut().enumerate() {
            *b = *c.get(offset as usize + i).unwrap_or(&0);
        }
    }
    fn notify(&mut self, q: usize, ctx: &mut Ctx) {
        let mut any = false;
        while let Ok(Some(chain)) = ctx.queues[q].pop(ctx.mem) {
            let request = chain.readable(ctx.mem).unwrap_or_default();
            let mut reply = Vec::with_capacity(chain.writable_len().min(1 << 20));
            let written = match self.server.handle_message(&mut Cursor::new(&request[..]), &mut reply) {
                Ok(()) => {
                    self.track(&request, &reply);
                    chain.write_all(ctx.mem, &reply).unwrap_or(0)
                }
                Err(_) => 0,
            };
            let _ = ctx.queues[q].add_used(ctx.mem, chain.head, written as u32);
            any = true;
        }
        if any {
            ctx.interrupt(q);
        }
    }
    fn save(&self, w: &mut Writer) {
        w.bytes(self.version.as_deref().unwrap_or(&[]));
        w.u32(self.fids.len() as u32);
        for (id, f) in &self.fids {
            w.u32(*id);
            w.bytes(f.attach.as_deref().unwrap_or(&[]));
            w.u32(f.path.len() as u32);
            for n in &f.path {
                w.bytes(n);
            }
            w.bool(f.open.is_some());
            w.u32(f.open.unwrap_or(0));
        }
    }
    fn load(&mut self, r: &mut Reader) -> io::Result<()> {
        let v = r.bytes()?;
        self.version = if v.is_empty() { None } else { Some(v) };
        self.fids.clear();
        for _ in 0..r.u32()? {
            let id = r.u32()?;
            let a = r.bytes()?;
            let n = r.u32()? as usize;
            let mut path = Vec::with_capacity(n);
            for _ in 0..n {
                path.push(r.bytes()?);
            }
            let opened = r.bool()?;
            let flags = r.u32()?;
            self.fids.insert(id, Fid { path, open: opened.then_some(flags), attach: if a.is_empty() { None } else { Some(a) } });
        }
        self.replay()
    }
    fn as_any(&mut self) -> &mut dyn Any {
        self
    }
}
