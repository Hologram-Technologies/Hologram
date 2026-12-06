//! virtio-vsock, host side, in process. The guest connects out to the host's ports (the agent on 1024, the egress
//! proxy on 3128); each port is a `crate::GuestPort` the machine registered. Nothing listens in the host's own network.

use super::virtio::{Ctx, Device, VirtioPci};
use crate::{GuestPort, GuestSender, Listener};
use std::any::Any;
use std::collections::{HashMap, VecDeque};
use std::io;
use std::sync::{Arc, Mutex, Weak};

pub const GUEST_CID: u64 = 3;
const HOST_CID: u64 = 2;
const HDR: usize = 44;
const TYPE_STREAM: u16 = 1;
const OP_REQUEST: u16 = 1;
const OP_RESPONSE: u16 = 2;
const OP_RST: u16 = 3;
const OP_SHUTDOWN: u16 = 4;
const OP_RW: u16 = 5;
const OP_CREDIT_UPDATE: u16 = 6;
const OP_CREDIT_REQUEST: u16 = 7;
const BUF_ALLOC: u32 = 1 << 20;
const MAX_PAYLOAD: usize = 4096;

type Key = (u32, u32); // (guest port, host port)

struct Conn {
    port: Box<dyn GuestPort>,
    fwd_cnt: u32,
    reported: u32,
    peer_buf_alloc: u32,
    peer_fwd_cnt: u32,
    tx_cnt: u32,
    pending: VecDeque<u8>,
}

pub struct Vsock {
    conns: HashMap<Key, Conn>,
    rx: VecDeque<(Key, u16, Vec<u8>)>,
    listeners: HashMap<u32, Listener>,
    me: Option<Weak<Mutex<VirtioPci>>>,
    reset_pending: bool,
}

impl Vsock {
    pub fn new(listeners: HashMap<u32, Listener>) -> Vsock {
        Vsock { conns: HashMap::new(), rx: VecDeque::new(), listeners, me: None, reset_pending: false }
    }

    /// The device's own handle, so the senders it gives ports can reach it.
    pub fn set_self(&mut self, me: Weak<Mutex<VirtioPci>>) {
        self.me = Some(me);
    }

    /// After a wake: every connection the guest had is gone, which the guest is told by a transport reset event.
    pub fn after_restore(&mut self) {
        self.reset_pending = true;
    }

    fn header(key: Key, op: u16, len: u32, fwd_cnt: u32) -> [u8; HDR] {
        let mut h = [0u8; HDR];
        h[0..8].copy_from_slice(&HOST_CID.to_le_bytes());
        h[8..16].copy_from_slice(&GUEST_CID.to_le_bytes());
        h[16..20].copy_from_slice(&key.1.to_le_bytes());
        h[20..24].copy_from_slice(&key.0.to_le_bytes());
        h[24..28].copy_from_slice(&len.to_le_bytes());
        h[28..30].copy_from_slice(&TYPE_STREAM.to_le_bytes());
        h[30..32].copy_from_slice(&op.to_le_bytes());
        h[36..40].copy_from_slice(&BUF_ALLOC.to_le_bytes());
        h[40..44].copy_from_slice(&fwd_cnt.to_le_bytes());
        h
    }

    /// Data from the host for a connection: queued, then sent as the guest's credit allows.
    pub fn send(&mut self, key: Key, data: &[u8], ctx: &mut Ctx) -> io::Result<()> {
        let c = self.conns.get_mut(&key).ok_or_else(|| io::Error::new(io::ErrorKind::NotConnected, "connection closed"))?;
        c.pending.extend(data);
        self.flush(ctx);
        Ok(())
    }

    pub fn pending(&self, key: Key) -> usize {
        self.conns.get(&key).map(|c| c.pending.len()).unwrap_or(0)
    }

    pub fn close(&mut self, key: Key, ctx: &mut Ctx) {
        if let Some(mut c) = self.conns.remove(&key) {
            c.port.closed();
            self.rx.push_back((key, OP_SHUTDOWN, Vec::new()));
            self.flush(ctx);
        }
    }

    fn sender(&self, key: Key) -> Box<dyn GuestSender> {
        Box::new(Sender { pci: self.me.clone().unwrap_or_default(), key })
    }

    fn packet(&mut self, hdr: &[u8], data: &[u8]) {
        let u32_at = |o: usize| u32::from_le_bytes(hdr[o..o + 4].try_into().unwrap_or([0; 4]));
        let u16_at = |o: usize| u16::from_le_bytes(hdr[o..o + 2].try_into().unwrap_or([0; 2]));
        let src_port = u32_at(16);
        let dst_port = u32_at(20);
        let op = u16_at(30);
        let key = (src_port, dst_port);
        let ty = u16_at(28);
        if ty != TYPE_STREAM {
            self.rx.push_back((key, OP_RST, Vec::new()));
            return;
        }
        if let Some(c) = self.conns.get_mut(&key) {
            c.peer_buf_alloc = u32_at(36);
            c.peer_fwd_cnt = u32_at(40);
        }
        match op {
            OP_REQUEST => {
                let listener = self.listeners.get(&dst_port).cloned();
                match listener {
                    Some(l) if !self.conns.contains_key(&key) => {
                        let port = l(self.sender(key));
                        self.conns.insert(
                            key,
                            Conn {
                                port,
                                fwd_cnt: 0,
                                reported: 0,
                                peer_buf_alloc: u32_at(36),
                                peer_fwd_cnt: u32_at(40),
                                tx_cnt: 0,
                                pending: VecDeque::new(),
                            },
                        );
                        self.rx.push_back((key, OP_RESPONSE, Vec::new()));
                    }
                    _ => self.rx.push_back((key, OP_RST, Vec::new())),
                }
            }
            OP_RW => match self.conns.get_mut(&key) {
                Some(c) => {
                    c.fwd_cnt = c.fwd_cnt.wrapping_add(data.len() as u32);
                    c.port.data(data);
                }
                None => self.rx.push_back((key, OP_RST, Vec::new())),
            },
            OP_CREDIT_REQUEST => self.rx.push_back((key, OP_CREDIT_UPDATE, Vec::new())),
            OP_CREDIT_UPDATE | OP_RESPONSE => {}
            OP_SHUTDOWN => {
                if let Some(mut c) = self.conns.remove(&key) {
                    c.port.closed();
                }
                self.rx.push_back((key, OP_RST, Vec::new()));
            }
            OP_RST => {
                if let Some(mut c) = self.conns.remove(&key) {
                    c.port.closed();
                }
            }
            _ => self.rx.push_back((key, OP_RST, Vec::new())),
        }
    }

    /// Moves what connections hold into packets, as far as each guest socket's credit goes, then the packets into
    /// the guest's receive buffers.
    fn flush(&mut self, ctx: &mut Ctx) {
        for (key, c) in self.conns.iter_mut() {
            while !c.pending.is_empty() {
                let in_flight = c.tx_cnt.wrapping_sub(c.peer_fwd_cnt);
                let credit = c.peer_buf_alloc.saturating_sub(in_flight) as usize;
                let n = credit.min(MAX_PAYLOAD).min(c.pending.len());
                if n == 0 {
                    break;
                }
                let data: Vec<u8> = c.pending.drain(..n).collect();
                c.tx_cnt = c.tx_cnt.wrapping_add(n as u32);
                self.rx.push_back((*key, OP_RW, data));
            }
            if c.fwd_cnt.wrapping_sub(c.reported) >= BUF_ALLOC / 4 {
                self.rx.push_back((*key, OP_CREDIT_UPDATE, Vec::new()));
            }
        }
        let mut any = false;
        while let Some((key, op, data)) = self.rx.pop_front() {
            let chain = match ctx.queues[0].pop(ctx.mem) {
                Ok(Some(c)) => c,
                _ => {
                    self.rx.push_front((key, op, data));
                    break;
                }
            };
            let fwd = self.conns.get(&key).map(|c| c.fwd_cnt).unwrap_or(0);
            if let Some(c) = self.conns.get_mut(&key) {
                c.reported = fwd;
            }
            // A buffer smaller than the packet takes what fits; the rest goes in the next.
            let room = chain.writable_len().saturating_sub(HDR);
            let mut data = data;
            if data.len() > room {
                let rest = data.split_off(room);
                self.rx.push_front((key, op, rest));
            }
            let mut pkt = Vec::with_capacity(HDR + data.len());
            pkt.extend_from_slice(&Self::header(key, op, data.len() as u32, fwd));
            pkt.extend_from_slice(&data);
            let written = if chain.writable_len() >= HDR { chain.write_all(ctx.mem, &pkt).unwrap_or(0) } else { 0 };
            let _ = ctx.queues[0].add_used(ctx.mem, chain.head, written as u32);
            any = true;
        }
        if any {
            ctx.interrupt(0);
        }
    }

    fn event_reset(&mut self, ctx: &mut Ctx) {
        if !self.reset_pending {
            return;
        }
        if let Ok(Some(chain)) = ctx.queues[2].pop(ctx.mem) {
            let n = chain.write_all(ctx.mem, &0u32.to_le_bytes()).unwrap_or(0);
            let _ = ctx.queues[2].add_used(ctx.mem, chain.head, n as u32);
            ctx.interrupt(2);
            self.reset_pending = false;
        }
    }

    /// Called once the guest's driver is running again after a wake.
    pub fn kick(&mut self, ctx: &mut Ctx) {
        self.event_reset(ctx);
        self.flush(ctx);
    }
}

impl Device for Vsock {
    fn id(&self) -> u16 {
        19
    }
    fn features(&self) -> u64 {
        0
    }
    fn queue_sizes(&self) -> &'static [u16] {
        &[256, 256, 16]
    }
    fn read_config(&self, offset: u64, data: &mut [u8]) {
        let c = GUEST_CID.to_le_bytes();
        for (i, b) in data.iter_mut().enumerate() {
            *b = *c.get(offset as usize + i).unwrap_or(&0);
        }
    }
    fn notify(&mut self, q: usize, ctx: &mut Ctx) {
        match q {
            1 => {
                let mut any = false;
                while let Ok(Some(chain)) = ctx.queues[1].pop(ctx.mem) {
                    if let Ok(bytes) = chain.readable(ctx.mem) {
                        if bytes.len() >= HDR {
                            let len = u32::from_le_bytes(bytes[24..28].try_into().unwrap_or([0; 4])) as usize;
                            let end = (HDR + len).min(bytes.len());
                            self.packet(&bytes[..HDR], &bytes[HDR..end]);
                        }
                    }
                    let _ = ctx.queues[1].add_used(ctx.mem, chain.head, 0);
                    any = true;
                }
                if any {
                    ctx.interrupt(1);
                }
                self.flush(ctx);
            }
            2 => self.event_reset(ctx),
            _ => self.flush(ctx),
        }
    }
    fn reset(&mut self) {
        for (_, mut c) in self.conns.drain() {
            c.port.closed();
        }
        self.rx.clear();
    }
    fn as_any(&mut self) -> &mut dyn Any {
        self
    }
}

/// A connection's way back to the guest, for the port's own threads.
struct Sender {
    pci: Weak<Mutex<VirtioPci>>,
    key: Key,
}

impl Sender {
    fn with<T>(&self, f: impl FnOnce(&mut Vsock, &mut Ctx) -> T) -> io::Result<T> {
        let pci = self.pci.upgrade().ok_or_else(|| io::Error::new(io::ErrorKind::NotConnected, "machine stopped"))?;
        let mut pci = pci.lock().map_err(|_| io::Error::other("vsock lock"))?;
        pci.with_device(|d, ctx| d.as_any().downcast_mut::<Vsock>().map(|v| f(v, ctx)))
            .flatten()
            .ok_or_else(|| io::Error::new(io::ErrorKind::NotConnected, "vsock not running"))
    }
}

impl GuestSender for Sender {
    fn send(&self, data: &[u8]) -> io::Result<()> {
        // Backpressure: a connection holding more than its share waits for the guest to read.
        for _ in 0..2000 {
            let queued = self.with(|v, _| v.pending(self.key))?;
            if queued < 4 * BUF_ALLOC as usize {
                break;
            }
            std::thread::sleep(std::time::Duration::from_millis(1));
        }
        self.with(|v, ctx| v.send(self.key, data, ctx))?
    }
    fn close(&self) {
        let _ = self.with(|v, ctx| v.close(self.key, ctx));
    }
}

pub fn listeners(list: Vec<(u32, Listener)>) -> HashMap<u32, Listener> {
    list.into_iter().collect()
}

pub type Shared = Arc<Mutex<VirtioPci>>;
