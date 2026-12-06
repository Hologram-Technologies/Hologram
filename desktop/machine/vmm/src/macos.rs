//! macOS: Apple's Virtualization framework, through objc2-virtualization. A skeleton: it checks that the framework
//! is there and refuses to start by name; the configuration below is the shape the working engine takes.
//!
//! The engine to build (the same five devices as Linux, all built into the framework):
//! - `VZLinuxBootLoader` with the kernel and initrd (the framework boots a Linux kernel directly, no firmware);
//! - `VZVirtioBlockDeviceConfiguration` over a `VZDiskImageStorageDeviceAttachment` of the overlay (copy-on-write is
//!   the overlay file's APFS clone of the published disk);
//! - `VZVirtioConsoleDeviceSerialPortConfiguration` for the console;
//! - `VZVirtioSocketDeviceConfiguration` for the agent and the egress proxy (`VZVirtioSocketListener` on 1024 and
//!   3128), so no network device, as on Linux;
//! - `VZVirtioFileSystemDeviceConfiguration` with a `VZSharedDirectory` for /workspace, tag `workspace`;
//! - sleep and wake: `saveMachineStateToURL` / `restoreMachineStateFromURL` (macOS 14+).
//! The app is signed with `com.apple.security.virtualization`.

use crate::{Config, Engine, Slept, Wiring};
use std::io;

/// Whether the framework says this Mac can run virtual machines.
pub fn available() -> bool {
    // SAFETY: a class method with no arguments, returning BOOL.
    unsafe { objc2_virtualization::VZVirtualMachine::isSupported() }
}

pub struct Vz;

impl Vz {
    pub fn start(_cfg: &Config, _wiring: Wiring) -> io::Result<Vz> {
        if !available() {
            return Err(io::Error::new(io::ErrorKind::Unsupported, "machine.unsupported: Virtualization.framework says this Mac cannot run virtual machines"));
        }
        Err(io::Error::new(io::ErrorKind::Unsupported, "machine.unsupported: the macOS engine is not built yet (desktop/machine/vmm/src/macos.rs)"))
    }
}

impl Engine for Vz {
    fn type_bytes(&self, _bytes: &[u8]) {}
    fn sleep(&self) -> io::Result<Slept> {
        Err(io::Error::new(io::ErrorKind::Unsupported, "not built yet"))
    }
    fn stop(&self) {}
    fn running(&self) -> bool {
        false
    }
}
