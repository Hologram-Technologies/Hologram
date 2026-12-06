//! Virtio 1.x over PCI: the split virtqueue, the modern PCI transport (one 16 KiB memory BAR) and MSI-X.
//!
//! The guest finds each device on PCI bus 0 through configuration mechanism #1, reads its virtio capabilities and
//! drives its queues; every interrupt is an MSI-X message the device sends through KVM.

use super::mem::GuestMem;
use super::snap::{Reader, Writer};
use kvm_ioctls::VmFd;
use std::io;
use std::sync::atomic::{fence, Ordering};
use std::sync::Arc;

pub const VIRTIO_F_VERSION_1: u64 = 1 << 32;
const DESC_F_NEXT: u16 = 1;
const DESC_F_WRITE: u16 = 2;

pub const BAR_SIZE: u64 = 0x4000;
const COMMON: u64 = 0x0000;
const ISR: u64 = 0x1000;
const DEVICE_CFG: u64 = 0x2000;
const NOTIFY: u64 = 0x3000;
const NOTIFY_MULTIPLIER: u32 = 4;
const MSIX_TABLE: u64 = 0x3800;
const MSIX_PBA: u64 = 0x3c00;
const MSIX_VECTORS: usize = 8;
const NO_VECTOR: u16 = 0xffff;

#[derive(Clone, Copy, Debug)]
pub struct Desc {
    pub addr: u64,
    pub len: u32,
    pub write: bool,
}

pub struct Chain {
    pub head: u16,
    pub descs: Vec<Desc>,
}

impl Chain {
    /// The bytes of the chain's device-readable part, in order.
    pub fn readable(&self, mem: &GuestMem) -> io::Result<Vec<u8>> {
        let mut out = Vec::new();
        for d in self.descs.iter().filter(|d| !d.write) {
            let at = out.len();
            out.resize(at + d.len as usize, 0);
            mem.read(d.addr, &mut out[at..])?;
        }
        Ok(out)
    }

    pub fn writable_len(&self) -> usize {
        self.descs.iter().filter(|d| d.write).map(|d| d.len as usize).sum()
    }

    /// Writes `data` across the chain's device-writable part; gives how much fitted.
    pub fn write_all(&self, mem: &GuestMem, data: &[u8]) -> io::Result<usize> {
        let mut done = 0;
        for d in self.descs.iter().filter(|d| d.write) {
            if done == data.len() {
                break;
            }
            let n = (d.len as usize).min(data.len() - done);
            mem.write(d.addr, &data[done..done + n])?;
            done += n;
        }
        Ok(done)
    }
}

#[derive(Default, Clone)]
pub struct Queue {
    pub max: u16,
    pub size: u16,
    pub ready: bool,
    pub desc: u64,
    pub avail: u64,
    pub used: u64,
    pub vector: u16,
    pub next_avail: u16,
    pub next_used: u16,
}

impl Queue {
    pub fn new(max: u16) -> Queue {
        Queue { max, size: max, vector: NO_VECTOR, ..Default::default() }
    }

    fn reset(&mut self) {
        *self = Queue::new(self.max);
    }

    /// The next chain the driver made available, if any.
    pub fn pop(&mut self, mem: &GuestMem) -> io::Result<Option<Chain>> {
        if !self.ready || self.size == 0 {
            return Ok(None);
        }
        let avail_idx = mem.read_u16(self.avail + 2)?;
        if avail_idx == self.next_avail {
            return Ok(None);
        }
        fence(Ordering::Acquire);
        let slot = (self.next_avail % self.size) as u64;
        let head = mem.read_u16(self.avail + 4 + 2 * slot)?;
        self.next_avail = self.next_avail.wrapping_add(1);
        let mut descs = Vec::new();
        let mut i = head;
        for _ in 0..self.size {
            if i >= self.size {
                return Err(io::Error::new(io::ErrorKind::InvalidData, "descriptor index out of range"));
            }
            let at = self.desc + 16 * i as u64;
            let addr = mem.read_u64(at)?;
            let len = mem.read_u32(at + 8)?;
            let flags = mem.read_u16(at + 12)?;
            let next = mem.read_u16(at + 14)?;
            descs.push(Desc { addr, len, write: flags & DESC_F_WRITE != 0 });
            if flags & DESC_F_NEXT == 0 {
                return Ok(Some(Chain { head, descs }));
            }
            i = next;
        }
        Err(io::Error::new(io::ErrorKind::InvalidData, "descriptor chain loops"))
    }

    /// Gives a chain back to the driver, `len` bytes of it written.
    pub fn add_used(&mut self, mem: &GuestMem, head: u16, len: u32) -> io::Result<()> {
        let slot = (self.next_used % self.size) as u64;
        let at = self.used + 4 + 8 * slot;
        mem.write_u32(at, head as u32)?;
        mem.write_u32(at + 4, len)?;
        self.next_used = self.next_used.wrapping_add(1);
        fence(Ordering::Release);
        mem.write_u16(self.used + 2, self.next_used)?;
        Ok(())
    }

    fn save(&self, w: &mut Writer) {
        w.u16(self.size);
        w.bool(self.ready);
        w.u64(self.desc);
        w.u64(self.avail);
        w.u64(self.used);
        w.u16(self.vector);
        w.u16(self.next_avail);
        w.u16(self.next_used);
    }

    fn load(&mut self, r: &mut Reader) -> io::Result<()> {
        self.size = r.u16()?;
        self.ready = r.bool()?;
        self.desc = r.u64()?;
        self.avail = r.u64()?;
        self.used = r.u64()?;
        self.vector = r.u16()?;
        self.next_avail = r.u16()?;
        self.next_used = r.u16()?;
        Ok(())
    }
}

/// Sends a device's interrupts: MSI-X through KVM.
pub struct Irq {
    vm: Arc<VmFd>,
    table: [[u32; 4]; MSIX_VECTORS],
    pending: u64,
    enabled: bool,
    masked: bool,
}

impl Irq {
    fn new(vm: Arc<VmFd>) -> Irq {
        let mut table = [[0u32; 4]; MSIX_VECTORS];
        for e in table.iter_mut() {
            e[3] = 1;
        }
        Irq { vm, table, pending: 0, enabled: false, masked: false }
    }

    pub fn signal(&mut self, vector: u16) {
        let v = vector as usize;
        if vector == NO_VECTOR || v >= MSIX_VECTORS || !self.enabled {
            return;
        }
        if self.masked || self.table[v][3] & 1 != 0 {
            self.pending |= 1 << v;
            return;
        }
        let e = self.table[v];
        let msi = kvm_bindings::kvm_msi { address_lo: e[0], address_hi: e[1], data: e[2], ..Default::default() };
        let _ = self.vm.signal_msi(msi);
    }

    fn deliver_pending(&mut self) {
        for v in 0..MSIX_VECTORS {
            if self.pending & (1 << v) != 0 && !self.masked && self.table[v][3] & 1 == 0 {
                self.pending &= !(1 << v);
                self.signal(v as u16);
            }
        }
    }
}

/// What a virtio device is, beneath the transport.
pub trait Device: Send {
    fn id(&self) -> u16;
    fn features(&self) -> u64;
    fn queue_sizes(&self) -> &'static [u16];
    fn read_config(&self, offset: u64, data: &mut [u8]);
    fn write_config(&mut self, _offset: u64, _data: &[u8]) {}
    /// The driver notified queue `q`; `ctx` gives the memory, the queues and the interrupt.
    fn notify(&mut self, q: usize, ctx: &mut Ctx);
    /// The driver set DRIVER_OK.
    fn activate(&mut self, _ctx: &mut Ctx) {}
    fn reset(&mut self) {}
    /// Makes what the device holds durable (a sleep, a stop).
    fn quiesce(&mut self) -> io::Result<()> {
        Ok(())
    }
    fn as_any(&mut self) -> &mut dyn std::any::Any;
    fn save(&self, _w: &mut Writer) {}
    fn load(&mut self, _r: &mut Reader) -> io::Result<()> {
        Ok(())
    }
}

pub struct Ctx<'a> {
    pub mem: &'a GuestMem,
    pub queues: &'a mut [Queue],
    pub irq: &'a mut Irq,
}

impl Ctx<'_> {
    pub fn interrupt(&mut self, q: usize) {
        let v = self.queues[q].vector;
        self.irq.signal(v);
    }
}

pub struct VirtioPci {
    pub device: Box<dyn Device>,
    config: [u8; 256],
    pub bar: u64,
    bar_sizing: bool,
    queues: Vec<Queue>,
    irq: Irq,
    status: u8,
    device_feature_select: u32,
    driver_feature_select: u32,
    driver_features: u64,
    queue_select: u16,
    config_vector: u16,
    isr: u8,
    mem: Arc<GuestMem>,
}

fn put16(c: &mut [u8], o: usize, v: u16) {
    c[o..o + 2].copy_from_slice(&v.to_le_bytes());
}
fn put32(c: &mut [u8], o: usize, v: u32) {
    c[o..o + 4].copy_from_slice(&v.to_le_bytes());
}

impl VirtioPci {
    pub fn new(device: Box<dyn Device>, bar: u64, vm: Arc<VmFd>, mem: Arc<GuestMem>) -> VirtioPci {
        let mut c = [0u8; 256];
        let id = device.id();
        put16(&mut c, 0x00, 0x1af4);
        put16(&mut c, 0x02, 0x1040 + id);
        put16(&mut c, 0x06, 0x0010); // status: capabilities list
        c[0x08] = 1; // revision: modern
        let class: u32 = match id {
            1 => 0x020000, // network
            2 => 0x018000, // storage
            _ => 0xff0000,
        };
        c[0x09] = class as u8;
        c[0x0a] = (class >> 8) as u8;
        c[0x0b] = (class >> 16) as u8;
        put32(&mut c, 0x10, bar as u32);
        put16(&mut c, 0x2c, 0x1af4);
        put16(&mut c, 0x2e, id);
        c[0x34] = 0x40;
        // virtio capabilities: common, ISR, device, notify, then MSI-X.
        let caps: [(usize, u8, u64, u32, usize); 4] =
            [(0x40, 1, COMMON, 0x38, 0x50), (0x50, 3, ISR, 1, 0x60), (0x60, 4, DEVICE_CFG, 0x100, 0x70), (0x70, 2, NOTIFY, 0x100, 0x84)];
        for (at, kind, offset, length, next) in caps {
            c[at] = 0x09;
            c[at + 1] = next as u8;
            c[at + 2] = if kind == 2 { 20 } else { 16 };
            c[at + 3] = kind;
            c[at + 4] = 0; // BAR 0
            put32(&mut c, at + 8, offset as u32);
            put32(&mut c, at + 12, length);
        }
        put32(&mut c, 0x70 + 16, NOTIFY_MULTIPLIER);
        c[0x84] = 0x11;
        c[0x85] = 0;
        put16(&mut c, 0x86, (MSIX_VECTORS - 1) as u16);
        put32(&mut c, 0x88, MSIX_TABLE as u32);
        put32(&mut c, 0x8c, MSIX_PBA as u32);
        let queues = device.queue_sizes().iter().map(|s| Queue::new(*s)).collect();
        VirtioPci {
            device,
            config: c,
            bar,
            bar_sizing: false,
            queues,
            irq: Irq::new(vm),
            status: 0,
            device_feature_select: 0,
            driver_feature_select: 0,
            driver_features: 0,
            queue_select: 0,
            config_vector: NO_VECTOR,
            isr: 0,
            mem,
        }
    }

    pub fn config_read(&self, offset: usize, data: &mut [u8]) {
        if offset == 0x10 && self.bar_sizing {
            let v = (!(BAR_SIZE as u32 - 1)).to_le_bytes();
            data.copy_from_slice(&v[..data.len()]);
            return;
        }
        for (i, b) in data.iter_mut().enumerate() {
            *b = *self.config.get(offset + i).unwrap_or(&0);
        }
    }

    pub fn config_write(&mut self, offset: usize, data: &[u8]) {
        match offset {
            0x10 if data.len() == 4 => {
                let v = u32::from_le_bytes(data.try_into().unwrap_or([0; 4]));
                if v == 0xffff_ffff {
                    self.bar_sizing = true;
                } else {
                    self.bar_sizing = false;
                    self.bar = (v as u64) & !(BAR_SIZE - 1);
                    put32(&mut self.config, 0x10, self.bar as u32);
                }
            }
            0x04 => {
                for (i, b) in data.iter().enumerate() {
                    if offset + i < 6 {
                        self.config[offset + i] = *b;
                    }
                }
            }
            0x86 | 0x87 => {
                // MSI-X message control: enable (bit 15) and function mask (bit 14).
                for (i, b) in data.iter().enumerate() {
                    if offset + i == 0x87 {
                        self.config[0x87] = *b & 0xc0;
                    }
                }
                let ctl = self.config[0x87];
                self.irq.enabled = ctl & 0x80 != 0;
                self.irq.masked = ctl & 0x40 != 0;
                self.irq.deliver_pending();
            }
            0x84 if data.len() >= 4 => {
                // A 32-bit write at the capability's start: the control word is its upper half.
                self.config_write(0x86, &data[2..4]);
            }
            _ => {}
        }
    }

    pub fn contains(&self, addr: u64) -> bool {
        self.bar != 0 && addr >= self.bar && addr < self.bar + BAR_SIZE
    }

    pub fn mmio_read(&mut self, addr: u64, data: &mut [u8]) {
        let off = addr - self.bar;
        data.fill(0);
        if off < ISR {
            let v = self.common_read(off);
            let b = v.to_le_bytes();
            let n = data.len().min(8);
            data[..n].copy_from_slice(&b[..n]);
        } else if off < DEVICE_CFG {
            if off == ISR {
                data[0] = self.isr;
                self.isr = 0;
            }
        } else if off < NOTIFY {
            self.device.read_config(off - DEVICE_CFG, data);
        } else if (MSIX_TABLE..MSIX_PBA).contains(&off) {
            let i = ((off - MSIX_TABLE) / 16) as usize;
            let w = (((off - MSIX_TABLE) % 16) / 4) as usize;
            if i < MSIX_VECTORS {
                let b = self.irq.table[i][w].to_le_bytes();
                let n = data.len().min(4);
                data[..n].copy_from_slice(&b[..n]);
            }
        } else if off >= MSIX_PBA {
            if off == MSIX_PBA {
                let b = self.irq.pending.to_le_bytes();
                let n = data.len().min(8);
                data[..n].copy_from_slice(&b[..n]);
            }
        }
    }

    pub fn mmio_write(&mut self, addr: u64, data: &[u8]) {
        let off = addr - self.bar;
        let mut b = [0u8; 8];
        let n = data.len().min(8);
        b[..n].copy_from_slice(&data[..n]);
        let v = u64::from_le_bytes(b);
        if off < ISR {
            self.common_write(off, v, data.len());
        } else if (DEVICE_CFG..NOTIFY).contains(&off) {
            self.device.write_config(off - DEVICE_CFG, data);
        } else if (NOTIFY..MSIX_TABLE).contains(&off) {
            let q = ((off - NOTIFY) / NOTIFY_MULTIPLIER as u64) as usize;
            self.notify(q);
        } else if (MSIX_TABLE..MSIX_PBA).contains(&off) {
            let i = ((off - MSIX_TABLE) / 16) as usize;
            let w = (((off - MSIX_TABLE) % 16) / 4) as usize;
            if i < MSIX_VECTORS {
                self.irq.table[i][w] = v as u32;
                if data.len() == 8 && w < 3 {
                    self.irq.table[i][w + 1] = (v >> 32) as u32;
                }
                self.irq.deliver_pending();
            }
        }
    }

    pub fn notify(&mut self, q: usize) {
        if q >= self.queues.len() || self.status & 4 == 0 {
            return;
        }
        let mem = self.mem.clone();
        let mut ctx = Ctx { mem: &mem, queues: &mut self.queues, irq: &mut self.irq };
        self.device.notify(q, &mut ctx);
    }

    /// Runs `f` with the device and its context: for work that does not start with a notify (a host's message to the
    /// guest, a reply from another thread).
    pub fn with_device<T>(&mut self, f: impl FnOnce(&mut dyn Device, &mut Ctx) -> T) -> Option<T> {
        if self.status & 4 == 0 {
            return None;
        }
        let mem = self.mem.clone();
        let mut ctx = Ctx { mem: &mem, queues: &mut self.queues, irq: &mut self.irq };
        Some(f(self.device.as_mut(), &mut ctx))
    }

    fn queue(&mut self) -> Option<&mut Queue> {
        self.queues.get_mut(self.queue_select as usize)
    }

    fn common_read(&mut self, off: u64) -> u64 {
        let features = self.device.features() | VIRTIO_F_VERSION_1;
        let q = self.queues.get(self.queue_select as usize).cloned().unwrap_or_default();
        match off {
            0x00 => self.device_feature_select as u64,
            0x04 => match self.device_feature_select {
                0 => features & 0xffff_ffff,
                1 => features >> 32,
                _ => 0,
            },
            0x08 => self.driver_feature_select as u64,
            0x0c => match self.driver_feature_select {
                0 => self.driver_features & 0xffff_ffff,
                1 => self.driver_features >> 32,
                _ => 0,
            },
            0x10 => self.config_vector as u64,
            0x12 => self.queues.len() as u64,
            0x14 => self.status as u64,
            0x15 => 0,
            0x16 => self.queue_select as u64,
            0x18 => q.size as u64,
            0x1a => q.vector as u64,
            0x1c => q.ready as u64,
            0x1e => self.queue_select as u64,
            0x20 => q.desc & 0xffff_ffff,
            0x24 => q.desc >> 32,
            0x28 => q.avail & 0xffff_ffff,
            0x2c => q.avail >> 32,
            0x30 => q.used & 0xffff_ffff,
            0x34 => q.used >> 32,
            _ => 0,
        }
    }

    fn common_write(&mut self, off: u64, v: u64, len: usize) {
        let lo = |old: u64| (old & !0xffff_ffff) | (v & 0xffff_ffff);
        let hi = |old: u64| (old & 0xffff_ffff) | ((v & 0xffff_ffff) << 32);
        match off {
            0x00 => self.device_feature_select = v as u32,
            0x08 => self.driver_feature_select = v as u32,
            0x0c => match self.driver_feature_select {
                0 => self.driver_features = (self.driver_features & !0xffff_ffff) | (v & 0xffff_ffff),
                1 => self.driver_features = (self.driver_features & 0xffff_ffff) | ((v & 0xffff_ffff) << 32),
                _ => {}
            },
            0x10 => self.config_vector = v as u16,
            0x14 => {
                let s = v as u8;
                if s == 0 {
                    self.reset();
                } else {
                    let was = self.status;
                    self.status = s;
                    if s & 4 != 0 && was & 4 == 0 {
                        let mem = self.mem.clone();
                        let mut ctx = Ctx { mem: &mem, queues: &mut self.queues, irq: &mut self.irq };
                        self.device.activate(&mut ctx);
                    }
                }
            }
            0x16 => self.queue_select = v as u16,
            0x18 => {
                if let Some(q) = self.queue() {
                    let s = v as u16;
                    if s.is_power_of_two() && s <= q.max {
                        q.size = s;
                    }
                }
            }
            0x1a => {
                if let Some(q) = self.queue() {
                    q.vector = v as u16;
                }
            }
            0x1c => {
                if let Some(q) = self.queue() {
                    q.ready = v & 1 == 1;
                }
            }
            0x20 => {
                if let Some(q) = self.queue() {
                    q.desc = if len == 8 { v } else { lo(q.desc) };
                }
            }
            0x24 => {
                if let Some(q) = self.queue() {
                    q.desc = hi(q.desc);
                }
            }
            0x28 => {
                if let Some(q) = self.queue() {
                    q.avail = if len == 8 { v } else { lo(q.avail) };
                }
            }
            0x2c => {
                if let Some(q) = self.queue() {
                    q.avail = hi(q.avail);
                }
            }
            0x30 => {
                if let Some(q) = self.queue() {
                    q.used = if len == 8 { v } else { lo(q.used) };
                }
            }
            0x34 => {
                if let Some(q) = self.queue() {
                    q.used = hi(q.used);
                }
            }
            _ => {}
        }
    }

    fn reset(&mut self) {
        self.status = 0;
        self.driver_features = 0;
        self.queue_select = 0;
        self.config_vector = NO_VECTOR;
        self.isr = 0;
        for q in self.queues.iter_mut() {
            q.reset();
        }
        self.device.reset();
    }

    pub fn save(&self, w: &mut Writer) {
        w.bytes(&self.config);
        w.u64(self.bar);
        w.u8(self.status);
        w.u64(self.driver_features);
        w.u16(self.config_vector);
        w.u32(self.queues.len() as u32);
        for q in &self.queues {
            q.save(w);
        }
        for e in &self.irq.table {
            for x in e {
                w.u32(*x);
            }
        }
        w.u64(self.irq.pending);
        w.bool(self.irq.enabled);
        w.bool(self.irq.masked);
        self.device.save(w);
    }

    pub fn load(&mut self, r: &mut Reader) -> io::Result<()> {
        let c = r.bytes()?;
        if c.len() != 256 {
            return Err(io::Error::new(io::ErrorKind::InvalidData, "PCI config space"));
        }
        self.config.copy_from_slice(&c);
        self.bar = r.u64()?;
        self.status = r.u8()?;
        self.driver_features = r.u64()?;
        self.config_vector = r.u16()?;
        let n = r.u32()? as usize;
        if n != self.queues.len() {
            return Err(io::Error::new(io::ErrorKind::InvalidData, "queue count"));
        }
        for q in self.queues.iter_mut() {
            q.load(r)?;
        }
        for e in self.irq.table.iter_mut() {
            for x in e.iter_mut() {
                *x = r.u32()?;
            }
        }
        self.irq.pending = r.u64()?;
        self.irq.enabled = r.bool()?;
        self.irq.masked = r.bool()?;
        self.device.load(r)
    }
}
