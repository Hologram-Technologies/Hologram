//! Hologram's native Linux machine: the same face as the tab's machine (wake, sleep, run, type, console, files),
//! run on the computer's own hypervisor, in process, with no QEMU.
//!
//! Every decision (which engine, which call a window may make in which state, where the guest may connect) is a word
//! of the proved LexLean model `desktop/machine/model`, projected by LexLean to the certified `rust-core` crate
//! `holo_machine_policy` and called through [`policy`]. This crate does the I/O.
//!
//! Engines: Linux KVM (`linux`, working), macOS Virtualization.framework and the Windows Hypervisor Platform
//! (`macos`, `windows`: skeletons behind the same [`Engine`] trait).

#![deny(unsafe_op_in_unsafe_fn)]

pub mod agent;
pub mod egress;
pub mod files;
pub mod kappa;
pub mod policy;
pub mod proto;

#[cfg(target_os = "linux")]
pub mod linux;
#[cfg(target_os = "macos")]
pub mod macos;
#[cfg(windows)]
pub mod windows;

pub use agent::Output;
pub use policy::{Call, Engine as EngineKind, Refusal, State, Window};

use std::collections::VecDeque;
use std::io;
use std::path::PathBuf;
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};

/// A connection the guest opened to one of the host's vsock ports.
pub trait GuestPort: Send {
    fn data(&mut self, data: &[u8]);
    fn closed(&mut self);
}

/// The way back to the guest on that connection.
pub trait GuestSender: Send + Sync {
    fn send(&self, data: &[u8]) -> io::Result<()>;
    fn close(&self);
}

/// What answers a vsock port: called once per connection the guest opens to it.
pub type Listener = Arc<dyn Fn(Box<dyn GuestSender>) -> Box<dyn GuestPort> + Send + Sync>;

type ConsoleListener = Box<dyn Fn(&[u8]) + Send>;

/// The serial console: the last 256 KiB it printed, and who is listening.
#[derive(Default)]
pub struct Console {
    recent: Mutex<VecDeque<u8>>,
    listeners: Mutex<Vec<(u64, ConsoleListener)>>,
    next: Mutex<u64>,
}

const CONSOLE_KEEP: usize = 256 * 1024;

impl Console {
    pub fn push(&self, bytes: &[u8]) {
        if let Ok(mut r) = self.recent.lock() {
            r.extend(bytes);
            let over = r.len().saturating_sub(CONSOLE_KEEP);
            r.drain(..over);
        }
        if let Ok(ls) = self.listeners.lock() {
            for (_, l) in ls.iter() {
                l(bytes);
            }
        }
    }

    pub fn recent(&self) -> Vec<u8> {
        self.recent.lock().map(|r| r.iter().copied().collect()).unwrap_or_default()
    }

    /// Calls `f` with everything printed from now on; gives the id `unlisten` takes.
    pub fn listen(&self, f: ConsoleListener) -> u64 {
        let id = self.next.lock().map(|mut n| {
            *n += 1;
            *n
        });
        let id = id.unwrap_or(0);
        if let Ok(mut ls) = self.listeners.lock() {
            ls.push((id, f));
        }
        id
    }

    pub fn unlisten(&self, id: u64) {
        if let Ok(mut ls) = self.listeners.lock() {
            ls.retain(|(i, _)| *i != id);
        }
    }
}

/// What a machine is made of. The kernel, initrd and disk are the published pieces (by κ label in Hologram); the
/// state folder holds what is the person's own: the disk's overlay and, while asleep, the snapshot.
#[derive(Clone, Debug)]
pub struct Config {
    /// The kernel: its ELF image, or a zstd bzImage (unpacked once, kept in `state/vmlinux`).
    pub kernel: PathBuf,
    pub initrd: Option<PathBuf>,
    /// The published disk, only ever read.
    pub disk: PathBuf,
    pub state: PathBuf,
    /// The host folder the guest sees as /workspace, and the only host folder it sees.
    pub workspace: PathBuf,
    pub cpus: u8,
    pub memory_mib: u32,
    /// Hosts the guest may reach through the egress proxy (`*.example.com` for subdomains). Empty: none.
    pub egress: Vec<String>,
    /// Extra kernel command line.
    pub cmdline: String,
    /// Confine the monitor (Landlock, seccomp) once it is set up. On by default.
    pub sandbox: bool,
    /// The κ store: pieces by label, shared by every machine that uses it (default `state/pieces`).
    pub store: PathBuf,
    /// A published snapshot (`blake3:<hex>`, its manifest's label in the store) to wake from when the machine has
    /// none of its own: the machine booted once, its agent up, so a first wake is a restore.
    pub from: Option<String>,
}

impl Config {
    pub fn new(kernel: PathBuf, initrd: Option<PathBuf>, disk: PathBuf, state: PathBuf, workspace: PathBuf) -> Config {
        let store = state.join("pieces");
        Config { kernel, initrd, disk, state, workspace, cpus: 4, memory_mib: 2048, egress: Vec::new(), cmdline: String::new(), sandbox: true, store, from: None }
    }
}

#[derive(Debug)]
pub enum Error {
    /// Refused by the model, by name.
    Refused(Refusal),
    /// This computer has no hypervisor this crate can drive.
    Unsupported(&'static str),
    Io(io::Error),
}

impl std::fmt::Display for Error {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        match self {
            Error::Refused(r) => write!(f, "{}", r.code()),
            Error::Unsupported(w) => write!(f, "machine.unsupported: {w}"),
            Error::Io(e) => write!(f, "machine.io: {e}"),
        }
    }
}

impl std::error::Error for Error {}

impl From<io::Error> for Error {
    fn from(e: io::Error) -> Error {
        Error::Io(e)
    }
}

impl From<Refusal> for Error {
    fn from(r: Refusal) -> Error {
        Error::Refused(r)
    }
}

pub type Result<T> = std::result::Result<T, Error>;

/// How a wake went.
#[derive(Debug, Clone)]
pub struct Woke {
    /// Restored from a snapshot (true) or booted (false).
    pub restored: bool,
    /// From the call to the vCPUs running.
    pub started: Duration,
}

/// How a sleep went.
#[derive(Debug, Clone)]
pub struct Slept {
    /// 1 MiB pieces of memory read and labelled (those changed since the wake).
    pub pieces_labelled: u64,
    /// Of those, pieces the store did not hold, so written.
    pub pieces_new: u64,
    /// The snapshot's manifest, by label: the machine, named.
    pub label: String,
    pub took: Duration,
}

/// One engine: a running guest on some hypervisor.
pub trait Engine: Send + Sync {
    /// Keys for the serial console.
    fn type_bytes(&self, bytes: &[u8]);
    /// Pauses the guest, writes its snapshot into the state folder, and stops it.
    fn sleep(&self) -> io::Result<Slept>;
    /// Stops the guest without a snapshot (its disk overlay is kept).
    fn stop(&self);
    /// Whether the guest is still running.
    fn running(&self) -> bool;
    /// The monitor's resident memory outside the guest's own, in bytes, where the engine can tell.
    fn monitor_bytes(&self) -> Option<u64> {
        None
    }
}

/// What every engine is given.
pub struct Wiring {
    pub console: Arc<Console>,
    pub listeners: Vec<(u32, Listener)>,
}

#[cfg(target_os = "linux")]
fn start_engine(cfg: &Config, wiring: Wiring) -> io::Result<(Box<dyn Engine>, bool)> {
    let (k, restored) = linux::Kvm::start(cfg, wiring)?;
    Ok((Box::new(k), restored))
}

#[cfg(target_os = "macos")]
fn start_engine(cfg: &Config, wiring: Wiring) -> io::Result<(Box<dyn Engine>, bool)> {
    let e = macos::Vz::start(cfg, wiring)?;
    Ok((Box::new(e), false))
}

#[cfg(windows)]
fn start_engine(cfg: &Config, wiring: Wiring) -> io::Result<(Box<dyn Engine>, bool)> {
    let e = windows::Whp::start(cfg, wiring)?;
    Ok((Box::new(e), false))
}

#[cfg(not(any(target_os = "linux", target_os = "macos", windows)))]
fn start_engine(_cfg: &Config, _wiring: Wiring) -> io::Result<(Box<dyn Engine>, bool)> {
    Err(io::Error::new(io::ErrorKind::Unsupported, "no hypervisor backend for this OS"))
}

/// Whether this computer offers a hypervisor this crate drives.
pub fn hypervisor_available() -> bool {
    #[cfg(target_os = "linux")]
    {
        std::fs::OpenOptions::new().read(true).write(true).open("/dev/kvm").is_ok()
    }
    #[cfg(target_os = "macos")]
    {
        macos::available()
    }
    #[cfg(windows)]
    {
        windows::available()
    }
    #[cfg(not(any(target_os = "linux", target_os = "macos", windows)))]
    {
        false
    }
}

/// A machine, asleep or awake. Every call is first put to the model (`policy::call`), with the window that made it.
pub struct Machine {
    cfg: Config,
    state: Mutex<State>,
    engine: Mutex<Option<Box<dyn Engine>>>,
    agent: Arc<agent::Agent>,
    console: Arc<Console>,
}

impl Machine {
    /// A machine, asleep. Nothing runs until `wake`.
    pub fn new(cfg: Config) -> Machine {
        Machine { cfg, state: Mutex::new(State::Asleep), engine: Mutex::new(None), agent: agent::Agent::new(), console: Arc::new(Console::default()) }
    }

    pub fn state(&self) -> State {
        self.state.lock().map(|s| *s).unwrap_or(State::Asleep)
    }

    fn allow(&self, window: Window, call: Call) -> Result<State> {
        let s = self.state();
        policy::call(window, s, call)?;
        Ok(s)
    }

    fn step(&self, event: policy::Event) {
        if let Ok(mut s) = self.state.lock() {
            *s = policy::next(*s, event);
        }
    }

    /// Wakes the machine: restored from its snapshot if it has one, else booted. Returns once the vCPUs run; the
    /// guest agent connects a moment later (`run` waits for it).
    pub fn wake(&self, window: Window) -> Result<Woke> {
        self.allow(window, Call::Wake)?;
        self.step(policy::Event::Wake);
        let t = Instant::now();
        let named = egress::Named(self.cfg.egress.clone());
        let agent = self.agent.clone();
        let listeners: Vec<(u32, Listener)> = vec![
            (proto::AGENT_PORT, Arc::new(move |s| agent.port(s))),
            (proto::PROXY_PORT, Arc::new(move |s| egress::port(named.clone(), s))),
        ];
        let wiring = Wiring { console: self.console.clone(), listeners };
        match start_engine(&self.cfg, wiring) {
            Ok((engine, restored)) => {
                // After a wake the guest's clock is where it slept: the agent sets it when it connects.
                let now = std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map(|d| d.as_nanos() as u64).unwrap_or(0);
                self.agent.set_on_connect(vec![proto::frame(proto::SET_TIME, 0, &now.to_le_bytes())]);
                if let Ok(mut e) = self.engine.lock() {
                    *e = Some(engine);
                }
                self.step(policy::Event::Woke);
                Ok(Woke { restored, started: t.elapsed() })
            }
            Err(e) => {
                self.step(policy::Event::Failed);
                Err(e.into())
            }
        }
    }

    /// Waits for the guest agent (the machine's shell is reachable).
    pub fn ready(&self, timeout: Duration) -> Result<Instant> {
        Ok(self.agent.wait_ready(timeout)?)
    }

    /// Puts the machine to sleep: its memory and devices to the state folder, the process's guest gone.
    pub fn sleep(&self, window: Window) -> Result<Slept> {
        self.allow(window, Call::Sleep)?;
        self.step(policy::Event::Sleep);
        let engine = self.engine.lock().ok().and_then(|mut e| e.take());
        let Some(engine) = engine else {
            self.step(policy::Event::Failed);
            return Err(Error::Refused(Refusal::NotAwake));
        };
        match engine.sleep() {
            Ok(s) => {
                self.agent.disconnect();
                self.step(policy::Event::Slept);
                Ok(s)
            }
            Err(e) => {
                if let Ok(mut slot) = self.engine.lock() {
                    *slot = Some(engine);
                }
                self.step(policy::Event::Failed);
                Err(e.into())
            }
        }
    }

    /// Runs a command in the guest (bash -c, in `cwd`), through the guest agent.
    pub fn run(&self, window: Window, command: &str, cwd: &str, timeout: Duration) -> Result<Output> {
        self.allow(window, Call::Run)?;
        Ok(self.agent.run(command, cwd, timeout)?)
    }

    /// Keys at the serial console, as the person types them.
    pub fn type_keys(&self, window: Window, bytes: &[u8]) -> Result<()> {
        self.allow(window, Call::Type)?;
        if let Some(e) = self.engine.lock().ok().as_ref().and_then(|e| e.as_ref()) {
            e.type_bytes(bytes);
        }
        Ok(())
    }

    /// The console: what it printed lately, and a way to hear what it prints next.
    pub fn console(&self, window: Window) -> Result<Arc<Console>> {
        self.allow(window, Call::Console)?;
        Ok(self.console.clone())
    }

    /// The shared folder (the guest's /workspace), read and written from the host.
    pub fn files(&self, window: Window) -> Result<files::Folder> {
        self.allow(window, Call::Files)?;
        Ok(files::Folder::new(self.cfg.workspace.clone()))
    }

    /// The monitor's own memory, outside the guest's.
    pub fn monitor_bytes(&self) -> Option<u64> {
        self.engine.lock().ok().and_then(|e| e.as_ref().and_then(|e| e.monitor_bytes()))
    }

    /// Stops the guest without a snapshot.
    pub fn stop(&self) {
        if let Some(e) = self.engine.lock().ok().and_then(|mut e| e.take()) {
            e.stop();
        }
        self.agent.disconnect();
        if let Ok(mut s) = self.state.lock() {
            *s = State::Asleep;
        }
    }
}

impl Drop for Machine {
    fn drop(&mut self) {
        self.stop();
    }
}
