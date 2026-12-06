//! What the vCPUs reach by port and by address: the serial console (COM1), the CMOS clock, the i8042's reset line,
//! PCI configuration mechanism #1 and the virtio devices' BARs. Anything else reads as all ones and ignores writes.

use super::snap::{Reader, Writer};
use super::virtio::VirtioPci;
use crate::Console;
use std::collections::VecDeque;
use std::io;
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::sync::{Arc, Mutex};
use vm_superio::serial::{NoEvents, SerialState};
use vm_superio::{Serial, Trigger};
use vmm_sys_util::eventfd::EventFd;

pub const SERIAL_IRQ: u32 = 4;

pub struct IrqLine(pub EventFd);

impl Trigger for IrqLine {
    type E = io::Error;
    fn trigger(&self) -> io::Result<()> {
        self.0.write(1)
    }
}

pub struct ConsoleOut(pub Arc<Console>);

impl io::Write for ConsoleOut {
    fn write(&mut self, buf: &[u8]) -> io::Result<usize> {
        self.0.push(buf);
        Ok(buf.len())
    }
    fn flush(&mut self) -> io::Result<()> {
        Ok(())
    }
}

type Uart = Serial<IrqLine, NoEvents, ConsoleOut>;

pub struct Slot {
    bar: AtomicU64,
    pub dev: Arc<Mutex<VirtioPci>>,
}

pub struct Bus {
    serial: Mutex<Uart>,
    input: Mutex<VecDeque<u8>>,
    cmos_index: Mutex<u8>,
    pci_address: Mutex<u32>,
    pub slots: Vec<Slot>,
    pub reset: AtomicBool,
}

fn bcd(v: u32) -> u8 {
    (((v / 10) << 4) | (v % 10)) as u8
}

/// Days since 1970-01-01 to (year, month, day), proleptic Gregorian.
fn civil(days: i64) -> (i64, u32, u32) {
    let z = days + 719_468;
    let era = z.div_euclid(146_097);
    let doe = z - era * 146_097;
    let yoe = (doe - doe / 1460 + doe / 36_524 - doe / 146_096) / 365;
    let y = yoe + era * 400;
    let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
    let mp = (5 * doy + 2) / 153;
    let d = (doy - (153 * mp + 2) / 5 + 1) as u32;
    let m = if mp < 10 { mp + 3 } else { mp - 9 } as u32;
    (if m <= 2 { y + 1 } else { y }, m, d)
}

impl Bus {
    pub fn new(irq: EventFd, console: Arc<Console>, devices: Vec<Arc<Mutex<VirtioPci>>>) -> Bus {
        let slots = devices
            .into_iter()
            .map(|dev| {
                let bar = dev.lock().map(|d| d.bar).unwrap_or(0);
                Slot { bar: AtomicU64::new(bar), dev }
            })
            .collect();
        Bus {
            serial: Mutex::new(Serial::new(IrqLine(irq), ConsoleOut(console))),
            input: Mutex::new(VecDeque::new()),
            cmos_index: Mutex::new(0),
            pci_address: Mutex::new(0),
            slots,
            reset: AtomicBool::new(false),
        }
    }

    /// Keys for the serial console, fed to the UART as fast as the guest reads them.
    pub fn type_bytes(&self, bytes: &[u8]) {
        if let Ok(mut q) = self.input.lock() {
            q.extend(bytes);
        }
        self.feed();
    }

    fn feed(&self) {
        let (Ok(mut q), Ok(mut s)) = (self.input.lock(), self.serial.lock()) else { return };
        while !q.is_empty() {
            let chunk: Vec<u8> = q.iter().take(16).copied().collect();
            match s.enqueue_raw_bytes(&chunk) {
                Ok(n) if n > 0 => {
                    q.drain(..n);
                }
                _ => break,
            }
        }
    }

    pub fn pio_read(&self, port: u16, data: &mut [u8]) {
        data.fill(0xff);
        match port {
            0x3f8..=0x3ff => {
                if let Ok(mut s) = self.serial.lock() {
                    data[0] = s.read((port - 0x3f8) as u8);
                }
                if port == 0x3f8 {
                    self.feed();
                }
            }
            0x71 => {
                let i = self.cmos_index.lock().map(|i| *i).unwrap_or(0);
                data[0] = self.cmos(i);
            }
            // No i8042: all ones says so at once (0 makes the kernel probe it for most of a second).
            0xcf8 if data.len() == 4 => {
                let a = self.pci_address.lock().map(|a| *a).unwrap_or(0);
                data.copy_from_slice(&a.to_le_bytes());
            }
            0xcfc..=0xcff => self.pci_config(port, Some(data), None),
            _ => {}
        }
    }

    pub fn pio_write(&self, port: u16, data: &[u8]) {
        match port {
            0x3f8..=0x3ff => {
                if let Ok(mut s) = self.serial.lock() {
                    let _ = s.write((port - 0x3f8) as u8, data[0]);
                }
            }
            0x70 => {
                if let Ok(mut i) = self.cmos_index.lock() {
                    *i = data[0] & 0x7f;
                }
            }
            0x64 if data[0] == 0xfe => self.reset.store(true, Ordering::SeqCst),
            0xcf8 if data.len() == 4 => {
                if let Ok(mut a) = self.pci_address.lock() {
                    *a = u32::from_le_bytes(data.try_into().unwrap_or([0; 4]));
                }
            }
            0xcfc..=0xcff => self.pci_config(port, None, Some(data)),
            _ => {}
        }
    }

    fn cmos(&self, index: u8) -> u8 {
        let now = std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map(|d| d.as_secs()).unwrap_or(0) as i64;
        let (y, mo, d) = civil(now.div_euclid(86_400));
        let s = now.rem_euclid(86_400) as u32;
        match index {
            0x00 => bcd(s % 60),
            0x02 => bcd((s / 60) % 60),
            0x04 => bcd(s / 3600),
            0x06 => bcd(((now.div_euclid(86_400) + 4).rem_euclid(7) + 1) as u32),
            0x07 => bcd(d),
            0x08 => bcd(mo),
            0x09 => bcd((y % 100) as u32),
            0x32 => bcd((y / 100) as u32),
            0x0a => 0x26,
            0x0b => 0x02,
            0x0d => 0x80,
            _ => 0,
        }
    }

    fn pci_config(&self, port: u16, read: Option<&mut [u8]>, write: Option<&[u8]>) {
        let a = self.pci_address.lock().map(|a| *a).unwrap_or(0);
        let enabled = a & 0x8000_0000 != 0;
        let bus = (a >> 16) & 0xff;
        let dev = ((a >> 11) & 0x1f) as usize;
        let func = (a >> 8) & 7;
        let offset = ((a & 0xfc) + (port as u32 - 0xcfc)) as usize;
        if !enabled || bus != 0 || func != 0 {
            return;
        }
        if dev == 0 {
            // The host bridge.
            if let Some(data) = read {
                let mut c = [0u8; 64];
                c[0..2].copy_from_slice(&0x8086u16.to_le_bytes());
                c[2..4].copy_from_slice(&0x29c0u16.to_le_bytes());
                c[0x0b] = 0x06;
                for (i, b) in data.iter_mut().enumerate() {
                    *b = *c.get(offset + i).unwrap_or(&0);
                }
            }
            return;
        }
        let Some(slot) = self.slots.get(dev - 1) else { return };
        let Ok(mut d) = slot.dev.lock() else { return };
        if let Some(data) = read {
            d.config_read(offset, data);
        }
        if let Some(data) = write {
            d.config_write(offset, data);
            slot.bar.store(d.bar, Ordering::SeqCst);
        }
    }

    fn slot_at(&self, addr: u64) -> Option<&Slot> {
        self.slots.iter().find(|s| {
            let b = s.bar.load(Ordering::Relaxed);
            b != 0 && addr >= b && addr < b + super::virtio::BAR_SIZE
        })
    }

    pub fn mmio_read(&self, addr: u64, data: &mut [u8]) {
        data.fill(0xff);
        if let Some(s) = self.slot_at(addr) {
            if let Ok(mut d) = s.dev.lock() {
                if d.contains(addr) {
                    d.mmio_read(addr, data);
                }
            }
        }
    }

    pub fn mmio_write(&self, addr: u64, data: &[u8]) {
        if let Some(s) = self.slot_at(addr) {
            if let Ok(mut d) = s.dev.lock() {
                if d.contains(addr) {
                    d.mmio_write(addr, data);
                }
            }
        }
    }

    pub fn save(&self, w: &mut Writer) -> io::Result<()> {
        let s = self.serial.lock().map_err(|_| io::Error::other("serial lock"))?.state();
        for b in [s.baud_divisor_low, s.baud_divisor_high, s.interrupt_enable, s.interrupt_identification, s.line_control, s.line_status, s.modem_control, s.modem_status, s.scratch] {
            w.u8(b);
        }
        w.bytes(&s.in_buffer);
        w.u8(self.cmos_index.lock().map(|i| *i).unwrap_or(0));
        w.u32(self.pci_address.lock().map(|a| *a).unwrap_or(0));
        for slot in &self.slots {
            slot.dev.lock().map_err(|_| io::Error::other("device lock"))?.save(w);
        }
        Ok(())
    }

    pub fn load(&self, r: &mut Reader, irq: EventFd, console: Arc<Console>) -> io::Result<()> {
        let mut b = [0u8; 9];
        for x in b.iter_mut() {
            *x = r.u8()?;
        }
        let state = SerialState {
            baud_divisor_low: b[0],
            baud_divisor_high: b[1],
            interrupt_enable: b[2],
            interrupt_identification: b[3],
            line_control: b[4],
            line_status: b[5],
            modem_control: b[6],
            modem_status: b[7],
            scratch: b[8],
            in_buffer: r.bytes()?,
        };
        let serial = Serial::from_state(&state, IrqLine(irq), NoEvents, ConsoleOut(console)).map_err(|e| io::Error::other(format!("serial state: {e:?}")))?;
        *self.serial.lock().map_err(|_| io::Error::other("serial lock"))? = serial;
        *self.cmos_index.lock().map_err(|_| io::Error::other("cmos lock"))? = r.u8()?;
        *self.pci_address.lock().map_err(|_| io::Error::other("pci lock"))? = r.u32()?;
        for slot in &self.slots {
            let mut d = slot.dev.lock().map_err(|_| io::Error::other("device lock"))?;
            d.load(r)?;
            slot.bar.store(d.bar, Ordering::SeqCst);
        }
        Ok(())
    }
}
