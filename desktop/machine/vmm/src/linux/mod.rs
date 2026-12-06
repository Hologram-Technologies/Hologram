//! The Linux engine: KVM, driven in process through rust-vmm's kvm-ioctls.
//!
//! Devices: COM1 (the console), virtio-blk (the copy-on-write disk), virtio-vsock (the guest agent and the egress
//! proxy), virtio-9p (/workspace), all on PCI with MSI-X. No network device: the guest's only way out is the proxy.

pub mod blk;
pub mod boot;
pub mod bus;
pub mod mem;
pub mod p9dev;
pub mod sandbox;
pub mod snap;
pub mod virtio;
pub mod vsock;

use crate::kappa::{self, Label, Store};
use crate::{Config, Engine, Slept, Wiring};
use bus::Bus;
use kvm_bindings::{
    kvm_clock_data, kvm_debugregs, kvm_irqchip, kvm_lapic_state, kvm_mp_state, kvm_pit_config, kvm_pit_state2, kvm_regs, kvm_sregs, kvm_vcpu_events,
    kvm_xcrs, Msrs, KVM_IRQCHIP_IOAPIC, KVM_IRQCHIP_PIC_MASTER, KVM_IRQCHIP_PIC_SLAVE, KVM_MAX_CPUID_ENTRIES, KVM_PIT_SPEAKER_DUMMY,
};
use kvm_ioctls::{Kvm as KvmSys, VcpuExit, VcpuFd, VmFd};
use mem::GuestMem;
use snap::{pod_bytes, pod_from, Reader, Writer};
use std::fs::{self, File};
use std::io::{self, Write as _};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Condvar, Mutex};
use std::thread::JoinHandle;
use std::time::{Duration, Instant};
use virtio::VirtioPci;
use vmm_sys_util::eventfd::EventFd;
use vmm_sys_util::signal::{register_signal_handler, Killable, SIGRTMIN};

const PCI_BAR_BASE: u64 = 0xc000_0000;
const MSR_IA32_MISC_ENABLE: u32 = 0x1a0;

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
enum Want {
    Run,
    Pause,
    Stop,
}

/// One vCPU's whole state, as KVM gives it.
#[derive(Clone)]
struct VcpuState {
    regs: kvm_regs,
    sregs: kvm_sregs,
    xsave: [u32; 1024],
    xcrs: kvm_xcrs,
    lapic: kvm_lapic_state,
    mp_state: kvm_mp_state,
    events: kvm_vcpu_events,
    debugregs: kvm_debugregs,
    msrs: Vec<(u32, u64)>,
}

struct Ctl {
    want: Want,
    parked: usize,
    states: Vec<Option<io::Result<VcpuState>>>,
    capture: bool,
    error: Option<String>,
}

struct Shared {
    ctl: Mutex<Ctl>,
    cv: Condvar,
    alive: AtomicBool,
}

pub struct Kvm {
    vm: Arc<VmFd>,
    mem: Arc<GuestMem>,
    bus: Arc<Bus>,
    shared: Arc<Shared>,
    threads: Mutex<Vec<JoinHandle<()>>>,
    cpus: usize,
    state_dir: std::path::PathBuf,
    store: Store,
    /// The label of each 1 MiB piece of memory as the machine woke (None: zeros), so a sleep labels only the
    /// pieces changed since.
    pieces: Vec<Option<Label>>,
}

fn other(e: impl std::fmt::Display) -> io::Error {
    io::Error::other(e.to_string())
}

extern "C" fn kick_handler(_: libc::c_int, _: *mut libc::siginfo_t, _: *mut libc::c_void) {}

fn msr_list(kvm: &KvmSys) -> io::Result<Vec<u32>> {
    Ok(kvm.get_msr_index_list().map_err(other)?.as_slice().to_vec())
}

/// Saves what KVM can read of the given MSRs (some it lists cannot be read; they are dropped).
fn read_msrs(vcpu: &VcpuFd, list: &[u32]) -> io::Result<Vec<(u32, u64)>> {
    let mut want: Vec<u32> = list.to_vec();
    for _ in 0..64 {
        let entries: Vec<kvm_bindings::kvm_msr_entry> = want.iter().map(|i| kvm_bindings::kvm_msr_entry { index: *i, ..Default::default() }).collect();
        let mut msrs = Msrs::from_entries(&entries).map_err(|e| other(format!("{e:?}")))?;
        let n = vcpu.get_msrs(&mut msrs).map_err(other)?;
        if n == want.len() {
            return Ok(msrs.as_slice().iter().map(|e| (e.index, e.data)).collect());
        }
        want.remove(n);
    }
    Err(other("could not read the vCPU's MSRs"))
}

fn capture(vcpu: &VcpuFd, msrs: &[u32]) -> io::Result<VcpuState> {
    Ok(VcpuState {
        regs: vcpu.get_regs().map_err(other)?,
        sregs: vcpu.get_sregs().map_err(other)?,
        xsave: vcpu.get_xsave().map_err(other)?.region,
        xcrs: vcpu.get_xcrs().map_err(other)?,
        lapic: vcpu.get_lapic().map_err(other)?,
        mp_state: vcpu.get_mp_state().map_err(other)?,
        events: vcpu.get_vcpu_events().map_err(other)?,
        debugregs: vcpu.get_debug_regs().map_err(other)?,
        msrs: read_msrs(vcpu, msrs)?,
    })
}

fn apply(vcpu: &VcpuFd, s: &VcpuState) -> io::Result<()> {
    vcpu.set_mp_state(s.mp_state).map_err(other)?;
    vcpu.set_regs(&s.regs).map_err(other)?;
    vcpu.set_sregs(&s.sregs).map_err(other)?;
    let mut xsave = vcpu.get_xsave().map_err(other)?;
    xsave.region = s.xsave;
    // SAFETY: the legacy 4 KiB xsave area, read from KVM on this CPU model by `capture`; KVM validates it.
    unsafe { vcpu.set_xsave(&xsave) }.map_err(other)?;
    vcpu.set_xcrs(&s.xcrs).map_err(other)?;
    vcpu.set_debug_regs(&s.debugregs).map_err(other)?;
    vcpu.set_lapic(&s.lapic).map_err(other)?;
    let entries: Vec<kvm_bindings::kvm_msr_entry> = s.msrs.iter().map(|(i, d)| kvm_bindings::kvm_msr_entry { index: *i, data: *d, ..Default::default() }).collect();
    let msrs = Msrs::from_entries(&entries).map_err(|e| other(format!("{e:?}")))?;
    vcpu.set_msrs(&msrs).map_err(other)?;
    vcpu.set_vcpu_events(&s.events).map_err(other)?;
    Ok(())
}

fn save_vcpu(w: &mut Writer, s: &VcpuState) {
    w.bytes(&pod_bytes(&s.regs));
    w.bytes(&pod_bytes(&s.sregs));
    w.bytes(&pod_bytes(&s.xsave));
    w.bytes(&pod_bytes(&s.xcrs));
    w.bytes(&pod_bytes(&s.lapic));
    w.bytes(&pod_bytes(&s.mp_state));
    w.bytes(&pod_bytes(&s.events));
    w.bytes(&pod_bytes(&s.debugregs));
    w.u32(s.msrs.len() as u32);
    for (i, d) in &s.msrs {
        w.u32(*i);
        w.u64(*d);
    }
}

fn load_vcpu(r: &mut Reader) -> io::Result<VcpuState> {
    let regs = pod_from(&r.bytes()?)?;
    let sregs = pod_from(&r.bytes()?)?;
    let xsave = pod_from(&r.bytes()?)?;
    let xcrs = pod_from(&r.bytes()?)?;
    let lapic = pod_from(&r.bytes()?)?;
    let mp_state = pod_from(&r.bytes()?)?;
    let events = pod_from(&r.bytes()?)?;
    let debugregs = pod_from(&r.bytes()?)?;
    let n = r.u32()? as usize;
    let mut msrs = Vec::with_capacity(n);
    for _ in 0..n {
        msrs.push((r.u32()?, r.u64()?));
    }
    Ok(VcpuState { regs, sregs, xsave, xcrs, lapic, mp_state, events, debugregs, msrs })
}

/// The kernel's ELF, unpacked from a bzImage once and kept beside the state, named by the bzImage's length and a
/// hash of its bytes.
fn kernel_elf(cfg: &Config) -> io::Result<Vec<u8>> {
    let image = fs::read(&cfg.kernel)?;
    if image.starts_with(b"\x7fELF") {
        return Ok(image);
    }
    use std::hash::{Hash, Hasher};
    let mut h = std::collections::hash_map::DefaultHasher::new();
    image.hash(&mut h);
    let cached = cfg.state.join(format!("vmlinux-{:016x}", h.finish()));
    if let Ok(elf) = fs::read(&cached) {
        return Ok(elf);
    }
    let elf = boot::kernel_elf(&image)?;
    let tmp = cached.with_extension("part");
    fs::write(&tmp, &elf)?;
    fs::rename(&tmp, &cached)?;
    Ok(elf)
}

impl Kvm {
    /// Boots, or restores from `cfg.state` when it holds a snapshot. Gives whether it restored.
    pub fn start(cfg: &Config, wiring: Wiring) -> io::Result<(Kvm, bool)> {
        fs::create_dir_all(&cfg.state)?;
        fs::create_dir_all(&cfg.workspace)?;
        let store = Store::open(&cfg.store)?;
        // The snapshot to wake from: the machine's own (its last sleep), else a published one named by its label.
        let snapshot = cfg.state.join("state");
        let manifest: Option<Vec<u8>> = if snapshot.exists() {
            Some(fs::read(&snapshot)?)
        } else if let Some(from) = &cfg.from {
            let l = kappa::parse(from).ok_or_else(|| other(format!("not a label: {from}")))?;
            Some(store.get(&l)?)
        } else {
            None
        };
        let own = snapshot.exists();
        let restore = manifest.is_some();
        let manifest = manifest.unwrap_or_default();
        let mut r = Reader::new(&manifest);
        let mut pieces: Vec<Option<Label>> = Vec::new();
        let mut disk_map = Vec::new();
        let mut disk_pieces: Vec<(u64, Label)> = Vec::new();
        if restore {
            if !manifest.starts_with(snap::MAGIC) {
                return Err(other("not a snapshot of this monitor"));
            }
            r = Reader::new(&manifest[snap::MAGIC.len()..]);
            let len = r.u64()?;
            if len != cfg.memory_mib as u64 * 1024 * 1024 {
                return Err(other("the snapshot's memory size differs from the machine's"));
            }
            for _ in 0..r.u32()? {
                pieces.push(if r.bool()? { Some(r.bytes()?.try_into().map_err(|_| other("a piece label"))?) } else { None });
            }
            disk_map = r.bytes()?;
            for _ in 0..r.u32()? {
                let i = r.u64()?;
                disk_pieces.push((i, r.bytes()?.try_into().map_err(|_| other("a piece label"))?));
            }
        }
        let kvm = KvmSys::new().map_err(other)?;
        let vm = Arc::new(kvm.create_vm().map_err(other)?);
        vm.set_tss_address(0xfffb_d000).map_err(other)?;
        vm.set_identity_map_address(0xfffb_c000).map_err(other)?;
        vm.create_irq_chip().map_err(other)?;
        let pit = kvm_pit_config { flags: KVM_PIT_SPEAKER_DUMMY, ..Default::default() };
        vm.create_pit2(pit).map_err(other)?;

        let size = cfg.memory_mib as usize * 1024 * 1024;
        if size as u64 > PCI_BAR_BASE {
            return Err(other("memory above 3 GiB is not laid out yet"));
        }
        // Memory: zeros, with each held piece mapped copy-on-write in its place.
        let mem = GuestMem::anonymous(size)?;
        if pieces.is_empty() {
            pieces = vec![None; size / kappa::PIECE];
        }
        for (i, l) in pieces.iter().enumerate() {
            if let Some(l) = l {
                mem.map_piece(i, &File::open(store.path(l))?)?;
            }
        }
        let mem = Arc::new(mem);
        let region = kvm_bindings::kvm_userspace_memory_region {
            slot: 0,
            guest_phys_addr: 0,
            memory_size: size as u64,
            userspace_addr: mem.host_address(),
            flags: 0,
        };
        // SAFETY: the region is the mapping `mem` owns; it outlives the VM (both are dropped together, the VM
        // first: `Kvm` holds `vm` before `mem`, and every vCPU thread is joined before either is dropped).
        unsafe { vm.set_user_memory_region(region) }.map_err(other)?;

        // Devices.
        let serial_irq = EventFd::new(libc::EFD_NONBLOCK).map_err(other)?;
        vm.register_irqfd(&serial_irq, bus::SERIAL_IRQ).map_err(other)?;
        if restore && !own {
            // A machine waking from a published snapshot: its disk overlay is made from the manifest's pieces.
            let size = fs::metadata(&cfg.disk)?.len();
            blk::Overlay::materialize(&cfg.state, size, &disk_map, &disk_pieces, &store)?;
        }
        let mut disk = blk::Overlay::open(&cfg.disk, &cfg.state)?;
        if restore {
            disk.set_labels(&disk_pieces);
        }
        let devices: Vec<Box<dyn virtio::Device>> = vec![
            Box::new(blk::Blk::new(disk)),
            Box::new(vsock::Vsock::new(vsock::listeners(wiring.listeners))),
            Box::new(p9dev::P9::new(&cfg.workspace)?),
        ];
        let pci: Vec<Arc<Mutex<VirtioPci>>> = devices
            .into_iter()
            .enumerate()
            .map(|(i, d)| Arc::new(Mutex::new(VirtioPci::new(d, PCI_BAR_BASE + 0x10_0000 * i as u64, vm.clone(), mem.clone()))))
            .collect();
        let vsock_dev = pci[1].clone();
        if let Ok(mut p) = vsock_dev.lock() {
            let weak = Arc::downgrade(&vsock_dev);
            if let Some(v) = p.device.as_any().downcast_mut::<vsock::Vsock>() {
                v.set_self(weak);
            }
        }
        let bus = Arc::new(Bus::new(serial_irq.try_clone().map_err(other)?, wiring.console.clone(), pci));

        let cpus = cfg.cpus.max(1) as usize;
        let base_cpuid = kvm.get_supported_cpuid(KVM_MAX_CPUID_ENTRIES).map_err(other)?;
        let mut vcpus = Vec::with_capacity(cpus);
        for id in 0..cpus {
            let vcpu = vm.create_vcpu(id as u64).map_err(other)?;
            vcpu.set_cpuid2(&boot::cpuid_for(&base_cpuid, id as u8, cpus as u8)).map_err(other)?;
            vcpus.push(vcpu);
        }
        let msrs = msr_list(&kvm)?;

        if restore {
            let n = r.u32()? as usize;
            if n != cpus {
                return Err(other("the snapshot has a different number of vCPUs"));
            }
            for vcpu in &vcpus {
                apply(vcpu, &load_vcpu(&mut r)?)?;
            }
            let pit: kvm_pit_state2 = pod_from(&r.bytes()?)?;
            vm.set_pit2(&pit).map_err(other)?;
            let clock: kvm_clock_data = pod_from(&r.bytes()?)?;
            let clock = kvm_clock_data { clock: clock.clock, flags: 0, ..Default::default() };
            vm.set_clock(&clock).map_err(other)?;
            for _ in 0..3 {
                let chip: kvm_irqchip = pod_from(&r.bytes()?)?;
                vm.set_irqchip(&chip).map_err(other)?;
            }
            bus.load(&mut r, serial_irq, wiring.console.clone())?;
            if let Ok(mut p) = vsock_dev.lock() {
                if let Some(v) = p.device.as_any().downcast_mut::<vsock::Vsock>() {
                    v.after_restore();
                }
            }
        } else {
            let elf = kernel_elf(cfg)?;
            let (entry, end) = boot::load_elf(&mem, &elf)?;
            let initrd = match &cfg.initrd {
                Some(p) => Some(boot::load_initrd(&mem, &fs::read(p)?, end)?),
                None => None,
            };
            let cmdline = format!(
                "console=ttyS0 quiet reboot=k panic=1 acpi=off pci=conf1 i8042.noaux i8042.nomux i8042.dumbkbd tsc=reliable random.trust_cpu=on root=/dev/vda rw {}",
                cfg.cmdline
            );
            boot::write_start_info(&mem, cmdline.trim(), initrd)?;
            boot::write_mptable(&mem, cpus as u8)?;
            boot::write_gdt(&mem)?;
            for (id, vcpu) in vcpus.iter().enumerate() {
                let mut lapic = vcpu.get_lapic().map_err(other)?;
                // LINT0: ExtINT; LINT1: NMI.
                let set = |lapic: &mut kvm_lapic_state, off: usize, mode: u32| {
                    let mut b = [0u8; 4];
                    for (i, x) in b.iter_mut().enumerate() {
                        *x = lapic.regs[off + i] as u8;
                    }
                    let v = (u32::from_le_bytes(b) & !0x700) | (mode << 8);
                    for (i, x) in v.to_le_bytes().iter().enumerate() {
                        lapic.regs[off + i] = *x as _;
                    }
                };
                set(&mut lapic, 0x350, 7);
                set(&mut lapic, 0x360, 4);
                vcpu.set_lapic(&lapic).map_err(other)?;
                let misc = Msrs::from_entries(&[kvm_bindings::kvm_msr_entry { index: MSR_IA32_MISC_ENABLE, data: 1, ..Default::default() }]).map_err(|e| other(format!("{e:?}")))?;
                vcpu.set_msrs(&misc).map_err(other)?;
                if id == 0 {
                    let mut sregs = vcpu.get_sregs().map_err(other)?;
                    let (regs, fpu) = boot::boot_registers(entry, &mut sregs);
                    vcpu.set_sregs(&sregs).map_err(other)?;
                    vcpu.set_regs(&regs).map_err(other)?;
                    vcpu.set_fpu(&fpu).map_err(other)?;
                }
            }
        }

        let shared = Arc::new(Shared {
            ctl: Mutex::new(Ctl { want: Want::Run, parked: 0, states: (0..cpus).map(|_| None).collect(), capture: false, error: None }),
            cv: Condvar::new(),
            alive: AtomicBool::new(true),
        });
        register_signal_handler(SIGRTMIN(), kick_handler).map_err(other)?;
        // The vCPU threads are started by a thread that first confines itself (Landlock holds for the threads a
        // thread starts after it), so the caller's own thread (a Tauri app's) is left as it was.
        let spawner = {
            let bus = bus.clone();
            let shared = shared.clone();
            let msrs = msrs.clone();
            let cfg = cfg.clone();
            std::thread::Builder::new().name("holo-machine".into()).spawn(move || -> io::Result<Vec<JoinHandle<()>>> {
                if cfg.sandbox {
                    sandbox::landlock(&cfg)?;
                }
                let mut threads = Vec::with_capacity(vcpus.len());
                for (id, vcpu) in vcpus.into_iter().enumerate() {
                    let bus = bus.clone();
                    let shared = shared.clone();
                    let msrs = msrs.clone();
                    let sandboxed = cfg.sandbox;
                    threads.push(std::thread::Builder::new().name(format!("vcpu{id}")).spawn(move || {
                        if sandboxed {
                            if let Err(e) = sandbox::seccomp_vcpu() {
                                stop_all(&shared, &format!("seccomp: {e}"));
                                return;
                            }
                        }
                        vcpu_loop(id, vcpu, bus, shared, msrs)
                    })?);
                }
                Ok(threads)
            })?
        };
        let threads = spawner.join().map_err(|_| other("the vCPU spawner panicked"))??;
        let k = Kvm { vm, mem, bus, shared, threads: Mutex::new(threads), cpus, state_dir: cfg.state.clone(), store, pieces };
        if restore {
            // The guest's vsock driver is told its connections are gone; the agent connects again.
            if let Ok(mut p) = vsock_dev.lock() {
                p.with_device(|d, ctx| {
                    if let Some(v) = d.as_any().downcast_mut::<vsock::Vsock>() {
                        v.kick(ctx);
                    }
                });
            }
            // The snapshot is spent: a crash from here on cold-boots from the disk rather than wake twice.
            let _ = fs::remove_file(&snapshot);
        }
        Ok((k, restore))
    }

    fn signal_all(&self) {
        if let Ok(t) = self.threads.lock() {
            for h in t.iter() {
                let _ = h.kill(SIGRTMIN());
            }
        }
    }

    /// Stops every vCPU at an instruction boundary; with `capture`, each gives its state.
    fn pause(&self, capture: bool) -> io::Result<Vec<VcpuState>> {
        {
            let mut c = self.shared.ctl.lock().map_err(|_| other("ctl lock"))?;
            c.want = Want::Pause;
            c.capture = capture;
            for s in c.states.iter_mut() {
                *s = None;
            }
        }
        let until = Instant::now() + Duration::from_secs(5);
        loop {
            self.signal_all();
            let c = self.shared.ctl.lock().map_err(|_| other("ctl lock"))?;
            let (c, _) = self.shared.cv.wait_timeout(c, Duration::from_millis(2)).map_err(|_| other("ctl lock"))?;
            if c.parked == self.cpus {
                if !capture {
                    return Ok(Vec::new());
                }
                let mut out = Vec::with_capacity(self.cpus);
                for s in c.states.iter() {
                    match s {
                        Some(Ok(v)) => out.push(v.clone()),
                        Some(Err(e)) => return Err(other(e)),
                        None => return Err(other("a vCPU gave no state")),
                    }
                }
                return Ok(out);
            }
            if Instant::now() > until {
                return Err(other("the vCPUs did not pause"));
            }
        }
    }

    fn halt_threads(&self) {
        if let Ok(mut c) = self.shared.ctl.lock() {
            c.want = Want::Stop;
        }
        self.shared.cv.notify_all();
        let threads: Vec<_> = self.threads.lock().map(|mut t| t.drain(..).collect()).unwrap_or_default();
        for _ in 0..1000 {
            if threads.iter().all(|h| h.is_finished()) {
                break;
            }
            for h in &threads {
                if !h.is_finished() {
                    let _ = h.kill(SIGRTMIN());
                }
            }
            std::thread::sleep(Duration::from_millis(1));
        }
        for h in threads {
            let _ = h.join();
        }
        self.shared.alive.store(false, Ordering::SeqCst);
    }

    /// Writes the snapshot as κ pieces and a manifest. Gives (pieces labelled, pieces new to the store, the
    /// manifest's label).
    fn write_snapshot(&self, states: &[VcpuState]) -> io::Result<(u64, u64, Label)> {
        let mut w = Writer::default();
        w.buf.extend_from_slice(snap::MAGIC);
        for slot in &self.bus.slots {
            slot.dev.lock().map_err(|_| other("device lock"))?.device.quiesce()?;
        }

        // Memory: only pieces holding pages this mapping owns privately (written since the wake, by the guest or a
        // device) are read and labelled; the rest keep the labels they woke with. Zero pieces are no pieces.
        let per = (kappa::PIECE / 4096) as u64;
        let mut dirty: Vec<usize> = self.mem.private_pages()?.iter().map(|p| (p / per) as usize).collect();
        dirty.dedup();
        let mut labels = self.pieces.clone();
        let zero = kappa::zero_label();
        let (mut labelled, mut new) = (0u64, 0u64);
        for batch in dirty.chunks(64) {
            let bytes: Vec<Vec<u8>> = batch.iter().map(|i| self.mem.piece(*i)).collect::<Result<_, _>>()?;
            let refs: Vec<&[u8]> = bytes.iter().map(|b| b.as_slice()).collect();
            let ls = kappa::label_all(&refs);
            for ((i, b), l) in batch.iter().zip(&bytes).zip(ls) {
                labelled += 1;
                if l == zero {
                    labels[*i] = None;
                } else {
                    new += self.store.put_labelled(&l, b)? as u64;
                    labels[*i] = Some(l);
                }
            }
        }
        w.u64(self.mem.len() as u64);
        w.u32(labels.len() as u32);
        for l in &labels {
            w.bool(l.is_some());
            if let Some(l) = l {
                w.bytes(l);
            }
        }
        // The disk overlay, the same way.
        let blk = self.bus.slots.first().ok_or_else(|| other("no disk"))?;
        let (map, disk) = {
            let mut d = blk.dev.lock().map_err(|_| other("device lock"))?;
            let b = d.device.as_any().downcast_mut::<blk::Blk>().ok_or_else(|| other("no disk"))?;
            b.disk.pieces(&self.store)?
        };
        w.bytes(&map);
        w.u32(disk.len() as u32);
        for (i, l) in &disk {
            w.u64(*i);
            w.bytes(l);
        }

        w.u32(states.len() as u32);
        for s in states {
            save_vcpu(&mut w, s);
        }
        let pit = self.vm.get_pit2().map_err(other)?;
        w.bytes(&pod_bytes(&pit));
        let clock = self.vm.get_clock().map_err(other)?;
        w.bytes(&pod_bytes(&clock));
        for chip_id in [KVM_IRQCHIP_PIC_MASTER, KVM_IRQCHIP_PIC_SLAVE, KVM_IRQCHIP_IOAPIC] {
            let mut chip = kvm_irqchip { chip_id, ..Default::default() };
            self.vm.get_irqchip(&mut chip).map_err(other)?;
            w.bytes(&pod_bytes(&chip));
        }
        self.bus.save(&mut w)?;

        let label = self.store.put(&w.buf)?;
        self.store.commit()?;
        let state = self.state_dir.join("state");
        let tmp = self.state_dir.join("state.part");
        let mut f = File::create(&tmp)?;
        f.write_all(&w.buf)?;
        f.sync_all()?;
        fs::rename(&tmp, &state)?;
        Ok((labelled, new, label))
    }

    /// The monitor's resident memory outside the guest's mapping: RSS less what the guest mapping holds.
    fn monitor_rss(&self) -> Option<u64> {
        let smaps = fs::read_to_string("/proc/self/smaps").ok()?;
        let start = self.mem.host_address();
        let mut total = 0u64;
        let mut guest = 0u64;
        let mut in_guest = false;
        for line in smaps.lines() {
            // A mapping's header: "start-end perms offset dev inode [path]".
            let first = line.split_whitespace().next().unwrap_or("");
            if let Some((a, b)) = first.split_once('-') {
                if let (Ok(a), Ok(_)) = (u64::from_str_radix(a, 16), u64::from_str_radix(b, 16)) {
                    // The guest's memory is one range, split into many mappings once pieces are mapped in it.
                    in_guest = a >= start && a < start + self.mem.len() as u64;
                    continue;
                }
            }
            if let Some(v) = line.strip_prefix("Rss:") {
                let kb: u64 = v.trim().trim_end_matches("kB").trim().parse().unwrap_or(0);
                total += kb * 1024;
                if in_guest {
                    guest += kb * 1024;
                }
            }
        }
        Some(total - guest)
    }
}

fn vcpu_loop(id: usize, mut vcpu: VcpuFd, bus: Arc<Bus>, shared: Arc<Shared>, msrs: Vec<u32>) {
    let mut exited_since_entry = false;
    loop {
        let want = shared.ctl.lock().map(|c| c.want).unwrap_or(Want::Stop);
        if want != Want::Run {
            if exited_since_entry {
                // Completes the I/O the last exit asked for, then returns at once: the state is then whole.
                vcpu.set_kvm_immediate_exit(1);
                let _ = vcpu.run();
                vcpu.set_kvm_immediate_exit(0);
                exited_since_entry = false;
            }
            let Ok(mut c) = shared.ctl.lock() else { return };
            if c.want == Want::Stop {
                return;
            }
            if c.capture {
                c.states[id] = Some(capture(&vcpu, &msrs));
            }
            c.parked += 1;
            shared.cv.notify_all();
            while c.want == Want::Pause {
                c = match shared.cv.wait(c) {
                    Ok(c) => c,
                    Err(_) => return,
                };
            }
            c.parked -= 1;
            if c.want == Want::Stop {
                return;
            }
            continue;
        }
        match vcpu.run() {
            Ok(exit) => {
                exited_since_entry = true;
                match exit {
                    VcpuExit::IoIn(port, data) => bus.pio_read(port, data),
                    VcpuExit::IoOut(port, data) => {
                        bus.pio_write(port, data);
                        if bus.reset.load(Ordering::SeqCst) {
                            stop_all(&shared, "the guest reset");
                        }
                    }
                    VcpuExit::MmioRead(addr, data) => bus.mmio_read(addr, data),
                    VcpuExit::MmioWrite(addr, data) => bus.mmio_write(addr, data),
                    VcpuExit::Hlt => {}
                    VcpuExit::Shutdown | VcpuExit::SystemEvent(..) => stop_all(&shared, "the guest shut down"),
                    VcpuExit::FailEntry(reason, cpu) => stop_all(&shared, &format!("vCPU {cpu} failed entry: {reason:#x}")),
                    VcpuExit::InternalError => stop_all(&shared, "KVM internal error"),
                    _ => {}
                }
            }
            Err(e) if e.errno() == libc::EINTR => {
                exited_since_entry = false;
            }
            Err(e) if e.errno() == libc::EAGAIN => {}
            Err(e) => {
                stop_all(&shared, &format!("KVM_RUN: {e}"));
                return;
            }
        }
    }
}

fn stop_all(shared: &Shared, why: &str) {
    if let Ok(mut c) = shared.ctl.lock() {
        c.want = Want::Stop;
        c.error.get_or_insert_with(|| why.to_string());
    }
    shared.alive.store(false, Ordering::SeqCst);
    shared.cv.notify_all();
}

impl Engine for Kvm {
    fn type_bytes(&self, bytes: &[u8]) {
        self.bus.type_bytes(bytes);
    }

    fn sleep(&self) -> io::Result<Slept> {
        let t = Instant::now();
        let states = self.pause(true)?;
        match self.write_snapshot(&states) {
            Ok((labelled, new, label)) => {
                self.halt_threads();
                Ok(Slept { pieces_labelled: labelled, pieces_new: new, label: kappa::text(&label), took: t.elapsed() })
            }
            Err(e) => {
                // Could not sleep: the guest goes on.
                if let Ok(mut c) = self.shared.ctl.lock() {
                    c.want = Want::Run;
                }
                self.shared.cv.notify_all();
                Err(e)
            }
        }
    }

    fn stop(&self) {
        let _ = self.pause(false);
        for slot in &self.bus.slots {
            if let Ok(mut d) = slot.dev.lock() {
                let _ = d.device.quiesce();
            }
        }
        self.halt_threads();
    }

    fn running(&self) -> bool {
        self.shared.alive.load(Ordering::SeqCst)
    }

    fn monitor_bytes(&self) -> Option<u64> {
        self.monitor_rss()
    }
}

impl Drop for Kvm {
    fn drop(&mut self) {
        self.halt_threads();
    }
}
