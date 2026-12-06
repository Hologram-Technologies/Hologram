//! The machine's decisions, as the proved model makes them.
//!
//! Every function here calls `holo_machine_policy::run`, LexLean's certified `rust-core` projection of
//! `HoloMachine.Machine.machineDecide` (desktop/machine/model/src/Machine.lex.tex), unedited. Nothing is decided in
//! this file: it only names the words' numbers. The theorems that hold of them are in MachineProofs.lex.tex.

use holo_machine_policy::run;

const WORD_ENGINE: u64 = 0;
const WORD_NEXT: u64 = 1;
const WORD_CALL: u64 = 2;
const WORD_GRANT: u64 = 3;
const WORD_EGRESS4: u64 = 4;
const WORD_EGRESS6: u64 = 5;

/// Which engine runs a machine.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Engine {
    /// The tab's emulator (hologram-compute in WebAssembly).
    Emulator,
    /// This crate: the computer's own hypervisor, in process.
    Native,
}

/// `engineFor`: native only where the app is there, a hypervisor is there, and the person allowed it.
pub fn engine_for(app: bool, hypervisor: bool, allowed: bool) -> Engine {
    match run(WORD_ENGINE, app as u64, hypervisor as u64, allowed as u64, 0, 0, 0) {
        1 => Engine::Native,
        _ => Engine::Emulator,
    }
}

/// A machine's place in its life.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum State {
    Asleep = 0,
    Waking = 1,
    Awake = 2,
    Sleeping = 3,
}

impl State {
    fn of(n: u64) -> State {
        match n {
            0 => State::Asleep,
            1 => State::Waking,
            2 => State::Awake,
            // `statesStayKnown`: the next state of a known state is known.
            _ => State::Sleeping,
        }
    }
}

/// What happens to a machine.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Event {
    Wake = 0,
    Woke = 1,
    Sleep = 2,
    Slept = 3,
    Failed = 4,
}

/// `lifecycleNext`: an event the state does not take leaves it as it was.
pub fn next(state: State, event: Event) -> State {
    State::of(run(WORD_NEXT, state as u64, event as u64, 0, 0, 0, 0))
}

/// The page's calls, the same six as the tab's machine (shell/machine-app.mjs).
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Call {
    Wake = 0,
    Sleep = 1,
    Run = 2,
    Type = 3,
    Console = 4,
    Files = 5,
}

impl Call {
    pub const ALL: [Call; 6] = [Call::Wake, Call::Sleep, Call::Run, Call::Type, Call::Console, Call::Files];
    /// The Tauri command a call is reached by.
    pub fn command(self) -> &'static str {
        match self {
            Call::Wake => "machine_wake",
            Call::Sleep => "machine_sleep",
            Call::Run => "machine_run",
            Call::Type => "machine_type",
            Call::Console => "machine_console",
            Call::Files => "machine_files",
        }
    }
}

/// Who calls: Hologram's own window, or any other.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Window {
    Own,
    Other,
}

/// A call refused, by name. The names are what the page sees (`error.code`).
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Refusal {
    NoGrant,
    NotAwake,
    NotAsleep,
    Busy,
    UnknownCall,
}

impl Refusal {
    pub fn code(self) -> &'static str {
        match self {
            Refusal::NoGrant => "machine.grant",
            Refusal::NotAwake => "machine.asleep",
            Refusal::NotAsleep => "machine.awake",
            Refusal::Busy => "machine.busy",
            Refusal::UnknownCall => "machine.call",
        }
    }
}

impl std::fmt::Display for Refusal {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.write_str(self.code())
    }
}

/// `callAnswer`: whether a window may make a call in a state.
pub fn call(window: Window, state: State, call: Call) -> Result<(), Refusal> {
    let w = match window {
        Window::Own => 0,
        Window::Other => 1,
    };
    match run(WORD_CALL, w, state as u64, call as u64, 0, 0, 0) {
        0 => Ok(()),
        1 => Err(Refusal::NoGrant),
        2 => Err(Refusal::NotAwake),
        3 => Err(Refusal::NotAsleep),
        4 => Err(Refusal::Busy),
        _ => Err(Refusal::UnknownCall),
    }
}

/// `callGranted`: whether a window holds the capability for a call's command at all. The Tauri capability for the
/// `machine_*` commands is generated from this word (see `tauri_capability`).
pub fn granted(window: Window, call: Call) -> bool {
    let w = match window {
        Window::Own => 0,
        Window::Other => 1,
    };
    run(WORD_GRANT, w, call as u64, 0, 0, 0, 0) == 1
}

/// The Tauri v2 capability for the machine plugin, decided by `callGranted`: the commands the own window holds, and
/// none for any other window. `own_label` is the label of Hologram's own window.
pub fn tauri_capability(own_label: &str) -> String {
    let allowed: Vec<String> = Call::ALL
        .iter()
        .filter(|c| granted(Window::Own, **c))
        .map(|c| format!("\"machine:allow-{}\"", c.command().trim_start_matches("machine_")))
        .collect();
    format!(
        "{{\"identifier\":\"hologram-machine\",\"description\":\"Generated from HoloMachine.Machine.callGranted\",\"windows\":[\"{}\"],\"permissions\":[{}]}}",
        own_label,
        allowed.join(",")
    )
}

/// Why a connection out of the guest was refused.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum EgressRefusal {
    NotNamed,
    Private,
    Port,
    Invalid,
}

impl EgressRefusal {
    pub fn code(self) -> &'static str {
        match self {
            EgressRefusal::NotNamed => "egress.not-named",
            EgressRefusal::Private => "egress.private",
            EgressRefusal::Port => "egress.port",
            EgressRefusal::Invalid => "egress.invalid",
        }
    }
}

fn egress_answer(n: u64) -> Result<(), EgressRefusal> {
    match n {
        0 => Ok(()),
        1 => Err(EgressRefusal::NotNamed),
        2 => Err(EgressRefusal::Private),
        3 => Err(EgressRefusal::Port),
        _ => Err(EgressRefusal::Invalid),
    }
}

/// `egressV4` / `egressV6`: whether the guest may reach `addr:port`, a host the person named (`named`). Deny by
/// default; private, loopback, link-local, shared and multicast ranges are refused whatever the name; ports 80 and
/// 443 only. An IPv4 address carried in IPv6 (`::ffff:a.b.c.d`) is judged as the IPv4 address it is.
pub fn egress(named: bool, addr: std::net::IpAddr, port: u16) -> Result<(), EgressRefusal> {
    use std::net::IpAddr;
    let named = named as u64;
    match addr {
        IpAddr::V4(v4) => {
            let [a, b, c, d] = v4.octets();
            egress_answer(run(WORD_EGRESS4, named, port as u64, a as u64, b as u64, c as u64, d as u64))
        }
        IpAddr::V6(v6) => {
            if let Some(v4) = v6.to_ipv4_mapped() {
                return egress(named == 1, IpAddr::V4(v4), port);
            }
            let s = v6.segments();
            egress_answer(run(WORD_EGRESS6, named, port as u64, s[0] as u64, s[1] as u64, 0, 0))
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::net::IpAddr;

    #[test]
    fn engine() {
        assert_eq!(engine_for(true, true, true), Engine::Native);
        assert_eq!(engine_for(true, false, true), Engine::Emulator);
        assert_eq!(engine_for(false, true, true), Engine::Emulator);
        assert_eq!(engine_for(true, true, false), Engine::Emulator);
    }

    #[test]
    fn lifecycle() {
        let mut s = State::Asleep;
        assert_eq!(next(s, Event::Sleep), State::Asleep);
        s = next(s, Event::Wake);
        assert_eq!(s, State::Waking);
        s = next(s, Event::Woke);
        assert_eq!(s, State::Awake);
        s = next(s, Event::Sleep);
        assert_eq!(s, State::Sleeping);
        assert_eq!(next(s, Event::Failed), State::Awake);
        assert_eq!(next(s, Event::Slept), State::Asleep);
    }

    #[test]
    fn calls() {
        assert_eq!(call(Window::Own, State::Awake, Call::Run), Ok(()));
        assert_eq!(call(Window::Other, State::Awake, Call::Run), Err(Refusal::NoGrant));
        assert_eq!(call(Window::Own, State::Asleep, Call::Run), Err(Refusal::NotAwake));
        assert_eq!(call(Window::Own, State::Awake, Call::Wake), Err(Refusal::NotAsleep));
        assert_eq!(call(Window::Own, State::Waking, Call::Files), Err(Refusal::Busy));
        assert_eq!(call(Window::Own, State::Asleep, Call::Console), Ok(()));
        for c in Call::ALL {
            assert!(granted(Window::Own, c));
            assert!(!granted(Window::Other, c));
        }
        assert!(tauri_capability("main").contains("machine:allow-run"));
    }

    #[test]
    fn egress_rule() {
        let ip = |s: &str| s.parse::<IpAddr>().unwrap();
        assert_eq!(egress(true, ip("151.101.1.1"), 443), Ok(()));
        assert_eq!(egress(false, ip("151.101.1.1"), 443), Err(EgressRefusal::NotNamed));
        for p in ["10.1.2.3", "127.0.0.1", "192.168.1.1", "172.16.0.1", "172.31.255.255", "169.254.169.254", "100.64.0.1", "0.0.0.0", "224.0.0.1", "255.255.255.255"] {
            assert_eq!(egress(true, ip(p), 443), Err(EgressRefusal::Private), "{p}");
        }
        assert_eq!(egress(true, ip("172.32.0.1"), 443), Ok(()));
        assert_eq!(egress(true, ip("151.101.1.1"), 22), Err(EgressRefusal::Port));
        assert_eq!(egress(true, ip("2606:4700::1"), 443), Ok(()));
        for p in ["::1", "fe80::1", "fc00::1", "fd12::1", "ff02::1", "2001:db8::1", "2002:a00:1::1", "::"] {
            assert_eq!(egress(true, ip(p), 443), Err(EgressRefusal::Private), "{p}");
        }
        assert_eq!(egress(true, ip("::ffff:10.0.0.1"), 443), Err(EgressRefusal::Private));
    }
}
