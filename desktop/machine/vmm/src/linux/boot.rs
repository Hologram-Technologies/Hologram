//! Booting the kernel through its PVH entry: no firmware, no real mode, no decompressor.
//!
//! The kernel's ELF image is copied to the addresses its program headers name, the initrd to the top of memory, and
//! the PVH start info (memory map, command line, initrd) to low memory. The boot CPU starts in 32-bit protected mode at
//! the entry the kernel's XEN_ELFNOTE_PHYS32_ENTRY note gives, with EBX pointing at the start info. SMP is described
//! by an MP table, as firmware would, since ACPI is off.

use super::mem::GuestMem;
use kvm_bindings::{kvm_fpu, kvm_regs, kvm_segment, kvm_sregs, CpuId};
use std::io;

pub const GDT_ADDR: u64 = 0x500;
pub const START_INFO_ADDR: u64 = 0x6000;
pub const MODLIST_ADDR: u64 = 0x6040;
pub const MEMMAP_ADDR: u64 = 0x7000;
pub const CMDLINE_ADDR: u64 = 0x20000;
pub const CMDLINE_MAX: usize = 4096;
pub const EBDA_START: u64 = 0x9fc00;
pub const HIGH_RAM: u64 = 0x10_0000;
pub const IOAPIC_ADDR: u32 = 0xfec0_0000;
pub const LAPIC_ADDR: u32 = 0xfee0_0000;

fn bad(msg: &str) -> io::Error {
    io::Error::new(io::ErrorKind::InvalidData, msg.to_string())
}

/// The kernel as an ELF image. A bzImage (the pinned `vmlinuz`) is unpacked to its ELF first: its payload is the
/// zstd-compressed vmlinux, which the kernel's own decompressor would otherwise unpack in the guest.
pub fn kernel_elf(image: &[u8]) -> io::Result<Vec<u8>> {
    if image.starts_with(b"\x7fELF") {
        return Ok(image.to_vec());
    }
    if image.len() < 0x250 || &image[0x202..0x206] != b"HdrS" {
        return Err(bad("the kernel is neither an ELF image nor a bzImage"));
    }
    let setup_sects = match image[0x1f1] {
        0 => 4,
        n => n as usize,
    };
    let payload_offset = u32::from_le_bytes(image[0x248..0x24c].try_into().map_err(|_| bad("header"))?) as usize;
    let payload_length = u32::from_le_bytes(image[0x24c..0x250].try_into().map_err(|_| bad("header"))?) as usize;
    let start = (setup_sects + 1) * 512 + payload_offset;
    let payload = image.get(start..start + payload_length).ok_or_else(|| bad("bzImage payload out of range"))?;
    if !payload.starts_with(&[0x28, 0xb5, 0x2f, 0xfd]) {
        return Err(bad("the bzImage's payload is not zstd; only zstd kernels are unpacked here"));
    }
    let mut out = Vec::with_capacity(64 << 20);
    let mut decoder = ruzstd::decoding::StreamingDecoder::new(payload).map_err(|e| bad(&format!("zstd: {e}")))?;
    io::copy(&mut decoder, &mut out)?;
    if !out.starts_with(b"\x7fELF") {
        return Err(bad("the bzImage's payload did not unpack to an ELF image"));
    }
    Ok(out)
}

fn u16_at(b: &[u8], o: usize) -> io::Result<u16> {
    Ok(u16::from_le_bytes(b.get(o..o + 2).ok_or_else(|| bad("ELF truncated"))?.try_into().map_err(|_| bad("ELF"))?))
}
fn u32_at(b: &[u8], o: usize) -> io::Result<u32> {
    Ok(u32::from_le_bytes(b.get(o..o + 4).ok_or_else(|| bad("ELF truncated"))?.try_into().map_err(|_| bad("ELF"))?))
}
fn u64_at(b: &[u8], o: usize) -> io::Result<u64> {
    Ok(u64::from_le_bytes(b.get(o..o + 8).ok_or_else(|| bad("ELF truncated"))?.try_into().map_err(|_| bad("ELF"))?))
}

/// Copies the ELF's loadable segments into guest memory and gives the PVH entry and the end of the image.
pub fn load_elf(mem: &GuestMem, elf: &[u8]) -> io::Result<(u64, u64)> {
    if elf.len() < 64 || elf[4] != 2 || elf[5] != 1 || u16_at(elf, 18)? != 62 {
        return Err(bad("not a 64-bit little-endian x86-64 ELF"));
    }
    let phoff = u64_at(elf, 32)? as usize;
    let phentsize = u16_at(elf, 54)? as usize;
    let phnum = u16_at(elf, 56)? as usize;
    let mut entry = None;
    let mut end = 0u64;
    for i in 0..phnum {
        let ph = phoff + i * phentsize;
        let kind = u32_at(elf, ph)?;
        let offset = u64_at(elf, ph + 8)? as usize;
        let paddr = u64_at(elf, ph + 24)?;
        let filesz = u64_at(elf, ph + 32)? as usize;
        let memsz = u64_at(elf, ph + 40)?;
        match kind {
            1 => {
                let data = elf.get(offset..offset + filesz).ok_or_else(|| bad("segment out of range"))?;
                mem.write(paddr, data)?;
                // The rest of the segment (bss) is already zero in fresh memory.
                end = end.max(paddr + memsz);
            }
            4 => {
                // Notes: namesz, descsz, type, name (aligned 4), desc (aligned 4).
                let mut n = offset;
                let stop = offset + filesz;
                while n + 12 <= stop {
                    let namesz = u32_at(elf, n)? as usize;
                    let descsz = u32_at(elf, n + 4)? as usize;
                    let kind = u32_at(elf, n + 8)?;
                    let name_at = n + 12;
                    let desc_at = name_at + namesz.div_ceil(4) * 4;
                    if kind == 18 && elf.get(name_at..name_at + 3) == Some(b"Xen") && descsz >= 4 {
                        entry = Some(u32_at(elf, desc_at)? as u64);
                    }
                    n = desc_at + descsz.div_ceil(4) * 4;
                }
            }
            _ => {}
        }
    }
    let entry = entry.ok_or_else(|| bad("the kernel has no PVH entry (XEN_ELFNOTE_PHYS32_ENTRY)"))?;
    Ok((entry, end))
}

/// The PVH start info: the memory map, the command line and the initrd as its one module.
pub fn write_start_info(mem: &GuestMem, cmdline: &str, initrd: Option<(u64, u64)>) -> io::Result<()> {
    let c = cmdline.as_bytes();
    if c.len() + 1 > CMDLINE_MAX {
        return Err(bad("command line too long"));
    }
    mem.write(CMDLINE_ADDR, c)?;
    mem.write(CMDLINE_ADDR + c.len() as u64, &[0])?;
    let ram = mem.len() as u64;
    let map: [(u64, u64, u32); 3] = [(0, EBDA_START, 1), (EBDA_START, 0xa0000 - EBDA_START, 2), (HIGH_RAM, ram - HIGH_RAM, 1)];
    for (i, (addr, size, kind)) in map.iter().enumerate() {
        let at = MEMMAP_ADDR + 24 * i as u64;
        mem.write(at, &addr.to_le_bytes())?;
        mem.write(at + 8, &size.to_le_bytes())?;
        mem.write(at + 16, &kind.to_le_bytes())?;
        mem.write(at + 20, &0u32.to_le_bytes())?;
    }
    let mut si = [0u8; 56];
    si[0..4].copy_from_slice(&0x336e_c578u32.to_le_bytes());
    si[4..8].copy_from_slice(&1u32.to_le_bytes());
    if let Some((addr, size)) = initrd {
        si[12..16].copy_from_slice(&1u32.to_le_bytes());
        si[16..24].copy_from_slice(&MODLIST_ADDR.to_le_bytes());
        let mut m = [0u8; 32];
        m[0..8].copy_from_slice(&addr.to_le_bytes());
        m[8..16].copy_from_slice(&size.to_le_bytes());
        mem.write(MODLIST_ADDR, &m)?;
    }
    si[24..32].copy_from_slice(&CMDLINE_ADDR.to_le_bytes());
    si[40..48].copy_from_slice(&MEMMAP_ADDR.to_le_bytes());
    si[48..52].copy_from_slice(&(map.len() as u32).to_le_bytes());
    mem.write(START_INFO_ADDR, &si)?;
    Ok(())
}

/// The initrd, whole, page-aligned at the top of memory. Gives its address and size.
pub fn load_initrd(mem: &GuestMem, initrd: &[u8], kernel_end: u64) -> io::Result<(u64, u64)> {
    let size = initrd.len() as u64;
    let top = mem.len() as u64;
    let addr = (top - size) & !0xfff;
    if addr < kernel_end {
        return Err(bad("the initrd does not fit above the kernel"));
    }
    mem.write(addr, initrd)?;
    Ok((addr, size))
}

fn checksum(b: &[u8]) -> u8 {
    0u8.wrapping_sub(b.iter().fold(0u8, |a, x| a.wrapping_add(*x)))
}

/// An MP table (Intel MultiProcessor Specification 1.4) at the EBDA: the CPUs, the I/O APIC and the ISA interrupts.
pub fn write_mptable(mem: &GuestMem, cpus: u8) -> io::Result<()> {
    let ioapic_id = cpus;
    let mut entries: Vec<u8> = Vec::new();
    let mut count = 0u16;
    for id in 0..cpus {
        let mut e = [0u8; 20];
        e[0] = 0; // processor
        e[1] = id;
        e[2] = 0x14;
        e[3] = 0x01 | if id == 0 { 0x02 } else { 0 };
        e[4..8].copy_from_slice(&0x600u32.to_le_bytes());
        e[8..12].copy_from_slice(&0x201u32.to_le_bytes());
        entries.extend_from_slice(&e);
        count += 1;
    }
    entries.extend_from_slice(&[1, 0, b'I', b'S', b'A', b' ', b' ', b' ']); // bus 0: ISA
    count += 1;
    let mut io = [0u8; 8];
    io[0] = 2;
    io[1] = ioapic_id;
    io[2] = 0x11;
    io[3] = 1;
    io[4..8].copy_from_slice(&IOAPIC_ADDR.to_le_bytes());
    entries.extend_from_slice(&io);
    count += 1;
    for irq in 0..16u8 {
        // I/O interrupt: INT, conforming polarity and trigger, ISA bus, IRQ -> I/O APIC pin.
        entries.extend_from_slice(&[3, 0, 0, 0, 0, irq, ioapic_id, irq]);
        count += 1;
    }
    // Local interrupts: ExtINT to LINT0, NMI to LINT1, on every local APIC.
    entries.extend_from_slice(&[4, 3, 0, 0, 0, 0, 0xff, 0]);
    entries.extend_from_slice(&[4, 1, 0, 0, 0, 0, 0xff, 1]);
    count += 2;

    let table_addr = EBDA_START + 16;
    let mut header = [0u8; 44];
    header[0..4].copy_from_slice(b"PCMP");
    let length = (44 + entries.len()) as u16;
    header[4..6].copy_from_slice(&length.to_le_bytes());
    header[6] = 4;
    header[8..16].copy_from_slice(b"HOLOGRAM");
    header[16..28].copy_from_slice(b"NATIVE      ");
    header[34..36].copy_from_slice(&count.to_le_bytes());
    header[36..40].copy_from_slice(&LAPIC_ADDR.to_le_bytes());
    let mut table = header.to_vec();
    table.extend_from_slice(&entries);
    table[7] = checksum(&table);
    if table_addr + table.len() as u64 > 0xa0000 {
        return Err(bad("MP table too large"));
    }
    mem.write(table_addr, &table)?;

    let mut fp = [0u8; 16];
    fp[0..4].copy_from_slice(b"_MP_");
    fp[4..8].copy_from_slice(&(table_addr as u32).to_le_bytes());
    fp[8] = 1;
    fp[9] = 4;
    fp[10] = checksum(&fp);
    mem.write(EBDA_START, &fp)?;
    // The BIOS data area's EBDA pointer (segment), where the kernel looks first.
    mem.write_u16(0x40e, (EBDA_START >> 4) as u16)?;
    Ok(())
}

fn seg(selector: u16, kind: u8, s: u8, db: u8, g: u8) -> kvm_segment {
    kvm_segment {
        base: 0,
        limit: 0xffff_ffff,
        selector,
        type_: kind,
        present: 1,
        dpl: 0,
        db,
        s,
        l: 0,
        g,
        avl: 0,
        unusable: 0,
        padding: 0,
    }
}

/// A flat GDT for 32-bit protected mode: null, code, data, TSS.
pub fn write_gdt(mem: &GuestMem) -> io::Result<()> {
    let gdt: [u64; 4] = [0, 0x00cf_9b00_0000_ffff, 0x00cf_9300_0000_ffff, 0x0080_8b00_0000_ffff];
    for (i, e) in gdt.iter().enumerate() {
        mem.write(GDT_ADDR + 8 * i as u64, &e.to_le_bytes())?;
    }
    Ok(())
}

/// The boot CPU's registers at the PVH entry.
pub fn boot_registers(entry: u64, sregs: &mut kvm_sregs) -> (kvm_regs, kvm_fpu) {
    sregs.cs = seg(0x08, 0xb, 1, 1, 1);
    let data = seg(0x10, 0x3, 1, 1, 1);
    sregs.ds = data;
    sregs.es = data;
    sregs.fs = data;
    sregs.gs = data;
    sregs.ss = data;
    sregs.tr = kvm_segment { limit: 0x67, ..seg(0x18, 0xb, 0, 0, 0) };
    sregs.gdt.base = GDT_ADDR;
    sregs.gdt.limit = 4 * 8 - 1;
    sregs.idt.base = 0;
    sregs.idt.limit = 0;
    sregs.cr0 = 0x11; // protected mode, extension type; paging off
    sregs.cr3 = 0;
    sregs.cr4 = 0;
    sregs.efer = 0;
    let regs = kvm_regs { rip: entry, rbx: START_INFO_ADDR, rflags: 0x2, ..Default::default() };
    let fpu = kvm_fpu { fcw: 0x37f, mxcsr: 0x1f80, ..Default::default() };
    (regs, fpu)
}

/// What each vCPU is told it is: its APIC id, how many there are, and that it runs under a hypervisor.
pub fn cpuid_for(base: &CpuId, id: u8, cpus: u8) -> CpuId {
    let mut c = base.clone();
    for e in c.as_mut_slice().iter_mut() {
        match e.function {
            1 => {
                e.ebx = (e.ebx & 0x0000_ffff) | ((cpus as u32) << 16) | ((id as u32) << 24);
                e.ecx |= 1 << 31;
                // HTT: more than one logical processor in the package.
                if cpus > 1 {
                    e.edx |= 1 << 28;
                }
            }
            0xb | 0x1f => {
                e.edx = id as u32;
            }
            0x8000_001e => {
                e.eax = id as u32;
            }
            _ => {}
        }
    }
    c
}
