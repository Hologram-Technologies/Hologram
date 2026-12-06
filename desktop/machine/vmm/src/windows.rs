//! Windows: the Windows Hypervisor Platform (WinHvPlatform.dll), through windows-sys. A skeleton: it asks WHP
//! whether a hypervisor is present and, if so, creates and sets up a partition to show the platform answers, then
//! refuses to start by name.
//!
//! The engine to build is the Linux engine's design on WHP's calls: `WHvCreatePartition`, `WHvMapGpaRange` over the
//! same guest memory, `WHvCreateVirtualProcessor` and `WHvRunVirtualProcessor` with the same exit handling (port I/O
//! for the console, the CMOS clock and PCI configuration; memory access for the virtio BARs), MSI-X through
//! `WHvRequestInterrupt`, the same PVH boot, devices and snapshot (`WHvGetVirtualProcessorRegisters` in place of
//! KVM's). The boot, virtio, block, vsock and 9p code is not KVM's and moves to a shared module unchanged.
//! OpenVMM (Microsoft, Rust) is the other path; it is larger and does not boot PVH.

use crate::{Config, Engine, Slept, Wiring};
use std::io;
use windows_sys::Win32::System::Hypervisor::{
    WHvCapabilityCodeHypervisorPresent, WHvCreatePartition, WHvDeletePartition, WHvGetCapability, WHvPartitionPropertyCodeProcessorCount,
    WHvSetPartitionProperty, WHvSetupPartition, WHV_CAPABILITY, WHV_PARTITION_HANDLE, WHV_PARTITION_PROPERTY,
};

/// Whether WHP reports a hypervisor (Windows features "Windows Hypervisor Platform" on).
pub fn available() -> bool {
    // SAFETY: WHV_CAPABILITY is a C union of integers and BOOLs, for which all zeros is a valid value.
    let mut cap: WHV_CAPABILITY = unsafe { std::mem::zeroed() };
    let mut written = 0u32;
    // SAFETY: a capability query into a zeroed buffer of exactly its size; the result is checked.
    let hr = unsafe { WHvGetCapability(WHvCapabilityCodeHypervisorPresent, &mut cap as *mut _ as *mut _, std::mem::size_of::<WHV_CAPABILITY>() as u32, &mut written) };
    // SAFETY: HypervisorPresent is the union's BOOL member for this code.
    hr >= 0 && unsafe { cap.HypervisorPresent } != 0
}

/// Creates a partition with `cpus` processors and sets it up, then deletes it: proof the platform answers here.
pub fn probe(cpus: u32) -> io::Result<()> {
    let mut p: WHV_PARTITION_HANDLE = 0;
    // SAFETY: WHP calls on a handle this function owns, each result checked, the partition deleted on every path.
    unsafe {
        let hr = WHvCreatePartition(&mut p);
        if hr < 0 {
            return Err(io::Error::other(format!("WHvCreatePartition: {hr:#x}")));
        }
        let mut prop: WHV_PARTITION_PROPERTY = std::mem::zeroed();
        prop.ProcessorCount = cpus;
        let hr = WHvSetPartitionProperty(p, WHvPartitionPropertyCodeProcessorCount, &prop as *const _ as *const _, std::mem::size_of::<WHV_PARTITION_PROPERTY>() as u32);
        if hr < 0 {
            WHvDeletePartition(p);
            return Err(io::Error::other(format!("WHvSetPartitionProperty: {hr:#x}")));
        }
        let hr = WHvSetupPartition(p);
        WHvDeletePartition(p);
        if hr < 0 {
            return Err(io::Error::other(format!("WHvSetupPartition: {hr:#x}")));
        }
    }
    Ok(())
}

pub struct Whp;

impl Whp {
    pub fn start(cfg: &Config, _wiring: Wiring) -> io::Result<Whp> {
        if !available() {
            return Err(io::Error::new(io::ErrorKind::Unsupported, "machine.unsupported: the Windows Hypervisor Platform is not on"));
        }
        probe(cfg.cpus as u32)?;
        Err(io::Error::new(io::ErrorKind::Unsupported, "machine.unsupported: the Windows engine is not built yet (desktop/machine/vmm/src/windows.rs)"))
    }
}

impl Engine for Whp {
    fn type_bytes(&self, _bytes: &[u8]) {}
    fn sleep(&self) -> io::Result<Slept> {
        Err(io::Error::new(io::ErrorKind::Unsupported, "not built yet"))
    }
    fn stop(&self) {}
    fn running(&self) -> bool {
        false
    }
}
