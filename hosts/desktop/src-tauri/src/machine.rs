// Step 2d: Hologram's Linux machine on the host's own hypervisor, as the core's `machine` commands (hologram-compute's
// hologram-hv, pinned by commit in Cargo.toml). The core decides nothing here: each call names the window making it,
// and hologram-hv puts it to its proved policy (model/src/Policy.lex.tex there): only Hologram's own window is granted
// the machine (`machine.grant`), a sleeping machine answers every call (files directly, run and type after a wake),
// a call is turned away only while the machine wakes or sleeps (`machine.busy`), and a screen size, an input event or
// a port outside what the machine offers is refused (`machine.call`). Anything else that fails is `machine.failed`.
//
// A machine is named by the page (`id`) and kept by κ: its base (kernel, initrd, disk) is a κ in the store, each sleep
// is a κ, and the core records the last one with the backend that made it, so the next start wakes it instead of
// booting, and a machine slept by one backend is never offered to another. The screen is read by one caller per
// machine, this plugin (hologram-hv keeps one record of the tiles shown per display): `machine_look` hands the page the
// changed tiles as bytes, and a new viewer asks for the whole screen first.
//
// Each machine also has a name, the κ of its birth object (32 random bytes in the store), and its disk is saved in its
// own folder under that name: on the guest's sync and before a sleep. A cold start, after the PC restarts too, opens at
// the last save; a wake is checked against it. A guest that never syncs loses its unsaved writes if the app is killed.
//
// Where hologram-hv has no engine yet (anything but Linux on x86-64 today; Windows through WHP is hologram-compute
// PR 202), every call is refused as `machine.failed` with that reason, never answered by a stand-in.

use std::collections::HashMap;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Condvar, Mutex, MutexGuard};
use std::time::{Duration, Instant};

use serde_json::{json, Value};
use tauri::{AppHandle, Manager, Runtime, Webview};

use crate::browser::{fail, Failure};
use crate::Home;

/// The commands, for build.rs and capabilities/machine.json.
#[allow(dead_code)]
pub const COMMANDS: &[&str] = &[
    "machine_list", "machine_state", "machine_wake", "machine_sleep", "machine_stop", "machine_run", "machine_type",
    "machine_console", "machine_files", "machine_read", "machine_write", "machine_remove", "machine_look",
    "machine_pointer", "machine_screen", "machine_input", "machine_forward", "machine_unforward", "machine_prepare",
    "machine_watch", "machine_watched", "machine_unwatch", "machine_start_without_sleep",
];

type Done = Result<Value, Failure>;

/// This app's own refusals: each one's name and its number in the table of `hvSay`. The engine numbers its own.
pub const ABSENT: (&str, u64) = ("machine.absent", 3);
pub const LIST: (&str, u64) = ("machine.list", 4);
pub const FOLDER: (&str, u64) = ("machine.folder", 5);
pub const IMAGE: (&str, u64) = ("machine.image", 6);
pub const NETWORK: (&str, u64) = ("machine.network", 18);

/// What is known of a refused start before there is a machine: Linux had not run, no try before, its image not known.
pub const NO_MACHINE: [u64; 3] = [0, 0, 2];

/// A refusal with the numbers of the sentence and the step the page shows, as hologram-hv's rules give them.
pub(crate) fn told((code, number): (&str, u64), [ran, tries, image]: [u64; 3], message: impl Into<String>) -> Failure {
    let sentence = hologram_hv_policy::hv_say::run(number, ran, tries);
    Failure { said: Some([sentence, hologram_hv_policy::hv_say_step::run(sentence, image)]), ..fail(code, message) }
}

/// The backend that sleeps and wakes machines here: a snapshot carries its name, and wakes only on the same one.
const BACKEND: &str = if cfg!(all(target_os = "linux", target_arch = "x86_64")) { "kvm" } else if cfg!(all(windows, target_arch = "x86_64")) { "whp" } else { "none" };

/// What the core keeps of a machine between starts: its base κ, its last sleep's κ, and the backend that slept it.
#[derive(Clone, Debug, Default, serde::Serialize, serde::Deserialize, PartialEq, Eq)]
pub struct Record {
    pub base: String,
    #[serde(default)]
    pub snapshot: Option<String>,
    #[serde(default)]
    pub backend: Option<String>,
    /// When the host last started, as it was at the sleep (see `host_boot`).
    #[serde(default)]
    pub host_boot: Option<String>,
    /// The machine's name: the κ of its birth object, 32 bytes from the system's random source kept in the store. A
    /// record made before names is named once, on its first open; its identity dates from then. Its disk is saved
    /// in its own folder under this name (`disk_dir`).
    #[serde(default)]
    pub name: Option<String>,
    /// Sleeps Linux was started fresh over, oldest first: named so they are never lost, and not woken by themselves.
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub left: Vec<String>,
    /// Whether Linux answered, before its last sleep, that its files were written to its disk.
    #[serde(default)]
    pub written_out: bool,
}

/// When this host last started: Linux's boot id, or on Windows the start's time in seconds since 1970 (now less the
/// time since start). None where it is not known. A snapshot slept before the host restarted is not woken: woken
/// after a restart, hologram-hv's machine stalls its input within seconds (seen on KVM, 2026-12-07; not root-caused),
/// so the machine boots from its base instead.
pub fn host_boot() -> Option<String> {
    #[cfg(target_os = "linux")]
    {
        return std::fs::read_to_string("/proc/sys/kernel/random/boot_id").ok().map(|s| s.trim().to_string());
    }
    #[cfg(windows)]
    {
        #[link(name = "kernel32")]
        extern "system" {
            fn GetTickCount64() -> u64;
        }
        let now = std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).ok()?.as_secs();
        let up = unsafe { GetTickCount64() } / 1000;
        return Some(now.saturating_sub(up).to_string());
    }
    #[allow(unreachable_code)]
    None
}

/// Whether two `host_boot` answers name the same start: equal, or two times within two minutes of each other (the
/// clock and the count since start drift apart by seconds).
pub fn same_boot(a: &str, b: &str) -> bool {
    match (a.parse::<u64>(), b.parse::<u64>()) {
        (Ok(x), Ok(y)) => x.abs_diff(y) <= 120,
        _ => a == b,
    }
}

/// The machines: their records (kept in machines.json in the app's data folder) and the live handles.
#[derive(Default)]
pub struct Machines {
    records: Mutex<HashMap<String, Record>>,
    live: Mutex<HashMap<String, Arc<Mutex<engine::Handle>>>>,
    watches: Mutex<HashMap<String, Arc<Watch>>>,
    /// When the window was asked to close while a machine was still awake.
    closing: Mutex<Option<Instant>>,
}

/// How long a second request to close changes nothing: a double click must not lose what is being saved.
const ASK_AGAIN: Duration = Duration::from_secs(3);

/// The longest a closing window is held: the time Linux has to write its files, and the sleep itself.
const CLOSE_LIMIT: Duration = Duration::from_secs(45);

/// Whether a closing window is held so that each machine still awake is put to sleep, or the app ends now, as
/// hologram-hv's rule `hvClosing` says. `waited`: how long ago closing was first asked for; `again`: asked once more.
pub fn hold_closing(awake: usize, waited: Option<Duration>, again: bool) -> bool {
    let (late, early) = (waited.is_some_and(|t| t >= CLOSE_LIMIT), waited.is_some_and(|t| t < ASK_AGAIN));
    hologram_hv_policy::hv_closing::run(awake as u64, late.into(), again.into(), early.into()) == 1
}

/// The machines not asleep. One that is busy, or being made, counts: nobody can say it is asleep.
fn awake(machines: &Machines) -> usize {
    let Ok(live) = machines.live.try_lock() else { return 1 };
    live.values().filter(|h| h.try_lock().map_or(true, |m| m.state() != "asleep")).count()
}

/// The window was asked to close: whether it may. While a machine is awake it may not: the window says so, each
/// machine is put to sleep, and the app then ends by itself, at the latest when the limit has passed.
pub fn may_close<R: Runtime>(app: &AppHandle<R>) -> bool {
    let machines = app.state::<Machines>();
    let mut since = machines.closing.lock().unwrap_or_else(|e| e.into_inner());
    let (up, waited) = (awake(&machines), since.map(|t| t.elapsed()));
    if !hold_closing(up, waited, waited.is_some()) {
        if up > 0 {
            end_now();
        }
        return true;
    }
    if waited.is_some() {
        return false;
    }
    *since = Some(Instant::now());
    drop(since);
    if let Some(main) = app.get_webview_window("main") {
        let _ = main.set_title(CLOSING_WORDS);
        let _ = main.eval(&format!("document.body.append(Object.assign(document.createElement('div'),{{role:'status',textContent:{},style:'position:fixed;inset:0;z-index:2147483647;display:grid;place-items:center;background:#1f1f1e;color:#eee;font:16px system-ui;white-space:pre-line;text-align:center'}}));setTimeout(()=>document.body.lastElementChild.textContent+='\\n'+{},{})", json!(CLOSING_WORDS), json!(CLOSING_AGAIN), ASK_AGAIN.as_millis()));
    }
    // The limit's own clock. It asks nothing and waits for nothing: neither the sleep, a lock nor the page can hold it.
    std::thread::spawn(|| {
        std::thread::sleep(CLOSE_LIMIT);
        end_now();
    });
    let app = app.clone();
    std::thread::spawn(move || {
        let machines = app.state::<Machines>();
        let live: Vec<_> = machines.live.lock().unwrap_or_else(|e| e.into_inner()).iter().map(|(id, h)| (id.clone(), h.clone())).collect();
        for (id, h) in live {
            let app = app.clone();
            std::thread::spawn(move || {
                unwatch(&app, &id);
                let mut m = h.lock().unwrap_or_else(|e| e.into_inner());
                if m.state() == "asleep" {
                    return;
                }
                // A sleep that fails leaves the machine awake, so the window is held until the limit.
                if let Ok(slept) = m.sleep(true) {
                    let _ = remember(&app, &id, &slept);
                }
            });
        }
        loop {
            std::thread::sleep(Duration::from_millis(100));
            let since = *machines.closing.lock().unwrap_or_else(|e| e.into_inner());
            if !hold_closing(awake(&machines), since.map(|t| t.elapsed()), false) {
                app.exit(0);
                return;
            }
        }
    });
    false
}

/// Ends the program at once. The system ends every thread, whatever it waits for; an ordinary exit first runs the
/// program's own ending, which a thread held in a disk write can hold too. Every save in the store and the disk folder
/// is made whole by a rename, so a stop here leaves the last whole one.
fn end_now() -> ! {
    #[cfg(windows)]
    {
        extern "system" {
            fn GetCurrentProcess() -> *mut std::ffi::c_void;
            fn TerminateProcess(process: *mut std::ffi::c_void, code: u32) -> i32;
        }
        // SAFETY: the first gives this process's own constant handle; the second takes it and an exit code.
        unsafe { TerminateProcess(GetCurrentProcess(), 0) };
    }
    std::process::exit(0)
}

/// What a closing window says while Linux is put to sleep.
const CLOSING_WORDS: &str = "Saving Linux. This window closes by itself.";

/// What it adds once a second request ends it.
const CLOSING_AGAIN: &str = "Press close again to stop waiting. What is not saved is then lost.";

/// One page watching a machine's screen (`machine_watch`): `stop` ends it; `taken` is whether the page has taken the
/// last look sent, so at most one is on its way and a slow page gets the newest tiles, never a queue of old ones.
#[derive(Default)]
pub struct Watch {
    stop: AtomicBool,
    /// Held while a look is taken and sent, and by `end`: once `end` returns, this watch takes and sends nothing more,
    /// so an unwatch followed at once by a watch never has the old one's look arrive after the new one's whole screen.
    gate: Mutex<()>,
    taken: Mutex<bool>,
    ready: Condvar,
}

impl Watch {
    /// Waits until the page has taken the last look, or the watch has stopped; false when it has stopped.
    fn wait_taken(&self) -> bool {
        let mut taken = self.taken.lock().unwrap();
        while !*taken && !self.stop.load(Ordering::Relaxed) {
            taken = self.ready.wait_timeout(taken, Duration::from_millis(250)).unwrap().0;
        }
        *taken = false;
        !self.stop.load(Ordering::Relaxed)
    }

    fn take(&self) {
        *self.taken.lock().unwrap() = true;
        self.ready.notify_all();
    }

    fn end(&self) {
        let _gate = self.gate.lock().unwrap();
        self.stop.store(true, Ordering::Relaxed);
        self.ready.notify_all();
    }
}

fn unwatch<R: Runtime>(app: &AppHandle<R>, id: &str) {
    if let Some(w) = app.state::<Machines>().watches.lock().unwrap().remove(id) {
        w.end();
    }
}

/// The sleep to wake, or none and the number of the sentence that says why Linux starts from its disk although it had
/// slept (0: it had not). hologram-hv's rules decide: `hvWake` from whose sleep it is and whether this computer
/// restarted since (`boot`, this start's `host_boot`), then `hvWakeDo` with what the page named.
pub fn wake_from(record: &Record, asked: Option<&str>, backend: &str, boot: Option<&str>) -> Result<(Option<String>, u64), Failure> {
    if record.snapshot.is_none() && asked.is_none() {
        return Ok((None, 0));
    }
    let named = asked.map_or(0, |a| if record.snapshot.as_deref() == Some(a) { 1 } else { 2 });
    let restarted = record.host_boot.as_deref().zip(boot).map_or(2, |(then, now)| u64::from(!same_boot(then, now)));
    let answer = hologram_hv_policy::hv_wake::run(u64::from(record.backend.as_deref() == Some(backend)), restarted);
    match hologram_hv_policy::hv_wake_do::run(named, answer) {
        0 => Ok((record.snapshot.clone(), 0)),
        1 => Ok((None, answer)),
        _ => Err(fail("machine.call", "a sleep was named that is not this machine's last")),
    }
}

fn folder<R: Runtime>(app: &AppHandle<R>) -> Result<PathBuf, Failure> {
    let dir = app.path().app_data_dir().map_err(|e| told(FOLDER, NO_MACHINE, format!("no data folder: {e}")))?.join("machines");
    std::fs::create_dir_all(dir.join("store")).map_err(|e| told(FOLDER, NO_MACHINE, format!("{}: {e}", dir.display())))?;
    Ok(dir)
}

/// A machine's own disk folder, in the app's data folder (`machines`, never the cache), under its name.
pub fn disk_folder(machines: &Path, name: &str) -> PathBuf {
    machines.join("disks").join(name.replace(':', "-"))
}

/// The one sentence the person sees when their machines can't be read: nothing was changed, so trying again is safe.
const KEPT: &str = "Your Linux files could not be opened. Nothing was changed.";

/// What this PC has right now, for the room rule: threads; memory free, memory Windows can still promise, and memory in
/// all, in MiB. 0 is "not read". Facts only: what follows from them is the printed rule's to say.
fn room() -> [u64; 4] {
    let threads = std::thread::available_parallelism().map_or(0, |n| n.get() as u64);
    #[cfg(not(windows))]
    return [threads, 0, 0, 0];
    #[cfg(windows)]
    {
        use windows::Win32::System::SystemInformation::{GlobalMemoryStatusEx, MEMORYSTATUSEX};
        let mut m = MEMORYSTATUSEX { dwLength: size_of::<MEMORYSTATUSEX>() as u32, ..Default::default() };
        // SAFETY: Windows fills in a record of this function's own; a call that fails leaves zeros.
        let _ = unsafe { GlobalMemoryStatusEx(&mut m) };
        [threads, m.ullAvailPhys >> 20, m.ullAvailPageFile >> 20, m.ullTotalPhys >> 20]
    }
}

/// The records kept at `path`: none when there is no list yet. A list that is there but can't be read is refused and
/// left exactly as it is: read as empty, the next save would write over the person's machines and their sleeps.
fn read_records(path: &Path) -> Result<HashMap<String, Record>, Failure> {
    match std::fs::read(path) {
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => Ok(HashMap::new()),
        Err(_) => Err(told(LIST, NO_MACHINE, KEPT)),
        Ok(bytes) => serde_json::from_slice(&bytes).map_err(|_| told(LIST, NO_MACHINE, KEPT)),
    }
}

/// Writes the records beside the list, makes them durable, then puts them in its place with one rename: a stop at any
/// moment leaves either the old list whole or the new one whole.
fn write_records(path: &Path, records: &HashMap<String, Record>) -> Result<(), Failure> {
    use std::io::Write;
    let bytes = serde_json::to_vec_pretty(records).map_err(|e| told(FOLDER, NO_MACHINE, e.to_string()))?;
    let beside = path.with_extension("json.new");
    let failed = |e: std::io::Error| told(FOLDER, NO_MACHINE, format!("{}: {e}", path.display()));
    let mut file = std::fs::File::create(&beside).map_err(failed)?;
    file.write_all(&bytes).and_then(|()| file.sync_all()).map_err(failed)?;
    drop(file);
    std::fs::rename(&beside, path).map_err(failed)
}

/// Names `base` as the record's base. A record that holds a sleep is never replaced: its sleep names the person's
/// Linux, so another base is refused and the record kept as it is.
fn rebase(record: &mut Record, base: &str) -> Result<(), Failure> {
    match (record.base == base, record.snapshot.is_some()) {
        (true, _) => Ok(()),
        (false, true) => {
            eprintln!("hologram machine: kept on its base {}, not {base}", record.base);
            Err(told(("sleep.image", 11), NO_MACHINE, "This Linux was made from another version, so it was not opened. Nothing was changed, and your files are still stored on this computer. You can choose another Linux from the menu."))
        }
        (false, false) => {
            *record = Record { base: base.to_string(), ..Record::default() };
            Ok(())
        }
    }
}

/// The record `id` wakes from, made from `asked` (the base the page names) only when there is none yet. A machine
/// that has a record opens from its own base: the page names the release's base on every call, which is no choice by
/// the person, so a newer release never replaces a person's Linux. Starting fresh from another base is its own word,
/// which no page sends yet (`rebase`).
fn record_for(records: &mut HashMap<String, Record>, id: &str, asked: Option<&str>) -> Result<Record, Failure> {
    let record = records.entry(id.to_string()).or_default();
    if let (true, Some(base)) = (record.base.is_empty(), asked) {
        rebase(record, base)?;
    }
    if record.base.is_empty() {
        records.remove(id);
        return Err(fail("machine.call", "there is no such Linux on it. Choose Debian in the View menu."));
    }
    Ok(record.clone())
}

fn load_records<R: Runtime>(app: &AppHandle<R>, machines: &Machines) -> Result<(), Failure> {
    let mut records = machines.records.lock().unwrap();
    if records.is_empty() {
        *records = read_records(&folder(app)?.join("machines.json"))?;
    }
    Ok(())
}

fn save_records<R: Runtime>(app: &AppHandle<R>, machines: &Machines) -> Result<(), Failure> {
    write_records(&folder(app)?.join("machines.json"), &machines.records.lock().unwrap())
}

/// Whether the caller is Hologram's own window: the model, not this function, decides what that means for the call.
fn own<R: Runtime>(webview: &Webview<R>) -> bool {
    let home = webview.state::<Home>();
    webview.label() == "main" && webview.url().is_ok_and(|here| crate::same_origin(&here, &home.0))
}

fn text<'a>(body: &'a Value, key: &str) -> Option<&'a str> {
    body.get(key).and_then(Value::as_str)
}

fn number(body: &Value, key: &str) -> Option<u64> {
    body.get(key).and_then(Value::as_u64)
}

fn id_of(body: &Value) -> Result<String, Failure> {
    // No caller chooses a size: the room rule does. One that asks is told, not ignored.
    if body.get("memory").or(body.get("vcpus")).is_some() {
        return Err(fail("machine.call", "a size was asked for, but Hologram chooses it. Ask again without a size."));
    }
    match text(body, "id") {
        Some(id) if !id.is_empty() && id.len() <= 64 && id.chars().all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_') => Ok(id.to_string()),
        _ => Err(fail("machine.call", "a machine is named by an id of letters, digits, - and _")),
    }
}

/// The page's bytes: text, or an array of numbers 0..255.
fn bytes_of(body: &Value, key: &str) -> Result<Vec<u8>, Failure> {
    match body.get(key) {
        Some(Value::String(s)) => Ok(s.as_bytes().to_vec()),
        Some(Value::Array(a)) => a.iter().map(|v| v.as_u64().filter(|n| *n < 256).map(|n| n as u8)).collect::<Option<Vec<u8>>>().ok_or_else(|| fail("machine.call", format!("{key} holds a number outside 0..255"))),
        _ => Err(fail("machine.call", format!("no {key}"))),
    }
}

/// The live handle of `id`, made from its record (or the base the page names) the first time it is asked for.
fn handle<R: Runtime>(app: &AppHandle<R>, body: &Value, own: bool) -> Result<(String, Arc<Mutex<engine::Handle>>), Failure> {
    let machines = app.state::<Machines>();
    load_records(app, &machines)?;
    let id = id_of(body)?;
    // Held from the question, through the making, to the answer: two first calls for one machine at the same moment
    // make one engine, not two. The list changes only at the end, so a call that broke off leaves it whole.
    let mut live = machines.live.lock().unwrap_or_else(|e| e.into_inner());
    if let Some(h) = live.get(&id) {
        return Ok((id, h.clone()));
    }
    let record = record_for(&mut machines.records.lock().unwrap(), &id, text(body, "base"))?;
    let (snapshot, from_disk) = wake_from(&record, text(body, "snapshot"), BACKEND, host_boot().as_deref())?;
    let dir = folder(app)?;
    // `hvName`: a machine keeps its name, one without gets it now, and a name that is no κ is refused, never a path.
    let has = record.name.as_deref().map_or(0, |n| if n.strip_prefix("blake3:").is_some_and(|h| h.len() == 64 && h.bytes().all(|b| b.is_ascii_hexdigit())) { 1 } else { 2 });
    let name = match (hologram_hv_policy::hv_name::run(has), record.name) {
        (0, Some(name)) => name,
        (1, _) => {
            let name = engine::born(&dir.join("store"))?;
            if let Some(r) = machines.records.lock().unwrap().get_mut(&id) {
                r.name = Some(name.clone());
            }
            save_records(app, &machines)?;
            name
        }
        _ => return Err(told(LIST, NO_MACHINE, KEPT)),
    };
    // A base the release publishes is opened as the one this app's import made of it (machine_prepare).
    #[cfg(all(any(target_os = "linux", windows), target_arch = "x86_64"))]
    let opened = crate::machine_base::local_of(&dir, &record.base).unwrap_or_else(|| record.base.clone());
    #[cfg(not(all(any(target_os = "linux", windows), target_arch = "x86_64")))]
    let opened = record.base.clone();
    let size = match (number(body, "width"), number(body, "height")) {
        (Some(w), Some(h)) => Some((w as u32, h as u32)),
        _ => None,
    };
    // The least memory Linux needs, and the most processors and memory it was tried with. Disk is not asked here.
    let [threads, free, promise, total] = room();
    let ask = |rule: fn(u64, u64, u64, u64, u64, u64, u64, u64, u64) -> u64| rule(threads, free, promise, total, 2048, 4, 2048, 0, 0);
    if ask(hologram_hv_policy::hv_device_says::run) > 1 {
        return Err(fail("machine.call", format!("there is not enough memory for it. This computer has {total} MB, and {} MB are available now.", free.min(promise))));
    }
    let made = engine::Handle::new(Settings {
        store: dir.join("store"),
        scratch: app.path().app_cache_dir().map(|d| d.join("machines")).unwrap_or_else(|_| std::env::temp_dir()),
        disk_dir: disk_folder(&dir, &name),
        last_sleep: record.snapshot.clone(),
        base: (opened, dir.join("image").join(record.base.trim_start_matches("blake3:").replace(['/', '\\', '.', ':'], "-")).join("disk.img")), // one folder's name, never a path
        snapshot,
        from_disk,
        memory_mib: ask(hologram_hv_policy::hv_device_memory::run),
        vcpus: ask(hologram_hv_policy::hv_device_processors::run) as u32,
        display: size,
        allow: body.get("allow").and_then(Value::as_array).map(|a| a.iter().filter_map(|v| v.as_str().map(str::to_string)).collect()).unwrap_or_default(),
    })?;
    // The console as it is written, to Hologram's own page (`hologramMachine.onConsole`): asked through hologram-hv's
    // listen, so the model grants it to Hologram's own window only, as every other call.
    let (to, named) = (app.clone(), id.clone());
    made.listen(own, Box::new(move |bytes: &[u8]| {
        if let Some(main) = to.get_webview_window("main") {
            let said = format!("window.__hologramMachineHeard?.({}, {})", json!(named), json!(String::from_utf8_lossy(bytes)));
            let _ = main.eval(&said);
        }
    }))?;
    let h = Arc::new(Mutex::new(made));
    live.insert(id.clone(), h.clone());
    save_records(app, &machines)?;
    Ok((id, h))
}

/// Whether a page's call may reach its machine. Any call wakes a machine that sleeps, and once the window closes none
/// may: a key let go just after Alt+F4 would start Linux again and hold the window until the limit.
pub fn may_call(asleep: bool, closing: bool) -> bool {
    !(asleep && closing)
}

/// The machine, held for one call. Both facts are read once it is held: a call that waited while the sleep was made
/// finds the machine asleep. A window that began to close never stops closing, so `closing` is only ever set.
fn for_call<'a, M>(machine: &'a Mutex<M>, asleep: impl Fn(&M) -> bool, closing: &Mutex<Option<Instant>>) -> Result<MutexGuard<'a, M>, Failure> {
    let held = machine.lock().unwrap();
    if may_call(asleep(&held), closing.lock().unwrap_or_else(|e| e.into_inner()).is_some()) {
        Ok(held)
    } else {
        Err(fail("machine.closing", "Hologram is closing"))
    }
}

/// Runs `work` on the machine `body` names, off the page's thread (a wake or a sleep takes seconds).
async fn with<R: Runtime, T: Send + 'static>(
    app: AppHandle<R>,
    webview: Webview<R>,
    body: Value,
    work: impl FnOnce(&mut engine::Handle, bool, &Value) -> Result<T, Failure> + Send + 'static,
) -> Result<(String, T), Failure> {
    let own = own(&webview);
    let (id, h) = handle(&app, &body, own)?;
    tauri::async_runtime::spawn_blocking(move || {
        let mut m = for_call(&h, |m| m.state() == "asleep", &app.state::<Machines>().closing)?;
        work(&mut m, own, &body).map(|t| (id, t))
    })
    .await
    .map_err(|e| fail("machine.failed", e.to_string()))?
}

/// Keeps `snapshot` as the machine's last sleep. When Linux had been started fresh over an earlier sleep (`left`), that
/// sleep's name is kept beside it: its objects are still in the store, so it can be offered later.
fn remember<R: Runtime>(app: &AppHandle<R>, id: &str, slept: &Value) -> Result<(), Failure> {
    let machines = app.state::<Machines>();
    let Some(snapshot) = slept.get("snapshot").and_then(Value::as_str) else { return Ok(()) };
    let said = |what: &str| slept.get(what) == Some(&Value::Bool(true));
    if let Some(r) = machines.records.lock().unwrap().get_mut(id) {
        let earlier = r.snapshot.take().filter(|old| hologram_hv_policy::hv_sleep_kept::run(said("left").into(), u64::from(old == snapshot)) == 1);
        r.left.extend(earlier);
        r.snapshot = Some(snapshot.to_string());
        r.written_out = said("written_out");
        r.backend = Some(BACKEND.to_string());
        r.host_boot = host_boot();
    }
    save_records(app, &machines)
}

#[tauri::command]
pub async fn machine_list<R: Runtime>(app: AppHandle<R>, _webview: Webview<R>, body: Value) -> Done {
    let machines = app.state::<Machines>();
    load_records(&app, &machines)?;
    let records = machines.records.lock().unwrap().clone();
    // Which engine carries a machine here: hologram-hv's proved word `hvEngine` (native only in the app, where a
    // hypervisor is present and the person allowed it), asked with the page's `permitted`. The page decides nothing.
    // The app offers no emulator (the owner, 2026-12-07): where the word is not native, the answer is "none" with the
    // refusal's reason, never a way to the emulated machine.
    let available = engine::available();
    let permitted = body.get("permitted").and_then(Value::as_bool).unwrap_or(false);
    let (word, why) = engine::engine(available, permitted);
    Ok(json!({ "backend": BACKEND, "available": available, "engine": word, "why": why, "machines": records }))
}

/// The published Linux image made ready once (src/machine_base.rs): `body.manifest` is the release's
/// machine/debian-base.json. Refused before any byte is fetched where this computer has no hypervisor to run it.
#[tauri::command]
pub async fn machine_prepare<R: Runtime>(app: AppHandle<R>, _webview: Webview<R>, body: Value) -> Done {
    if !engine::available() {
        let (_, why) = engine::engine(false, true);
        return Err(told(ABSENT, NO_MACHINE, why.unwrap_or("no hypervisor here")));
    }
    prepare(app, body).await
}

#[cfg(all(any(target_os = "linux", windows), target_arch = "x86_64"))]
async fn prepare<R: Runtime>(app: AppHandle<R>, body: Value) -> Done {
    let m = crate::machine_base::manifest(body.get("manifest").unwrap_or(&Value::Null))?;
    let dir = folder(&app)?;
    tauri::async_runtime::spawn_blocking(move || {
        let say = |progress: Value| {
            if let Some(main) = app.get_webview_window("main") {
                let _ = main.eval(&format!("window.__hologramMachineProgress?.({progress})"));
            }
        };
        crate::machine_base::prepare(&dir, &m, &say)
    })
    .await
    .map_err(|e| fail("machine.failed", e.to_string()))?
}

#[cfg(not(all(any(target_os = "linux", windows), target_arch = "x86_64")))]
async fn prepare<R: Runtime>(_app: AppHandle<R>, _body: Value) -> Done {
    Err(fail("machine.failed", "hologram-hv has no engine on this computer"))
}

#[tauri::command]
pub async fn machine_state<R: Runtime>(app: AppHandle<R>, webview: Webview<R>, body: Value) -> Done {
    with(app, webview, body, |m, _, _| Ok(m.state())).await.map(|(_, s)| Value::String(s))
}

#[tauri::command]
pub async fn machine_wake<R: Runtime>(app: AppHandle<R>, webview: Webview<R>, body: Value) -> Done {
    with(app, webview, body, |m, own, _| m.wake(own)).await.map(|(_, w)| w)
}

/// Linux started from its disk after its last sleep was refused, on the person's word: hologram-hv's `hvStartWithout`
/// decides whether that may be done.
#[tauri::command]
pub async fn machine_start_without_sleep<R: Runtime>(app: AppHandle<R>, webview: Webview<R>, body: Value) -> Done {
    with(app, webview, body, |m, own, _| m.start_without_sleep(own)).await.map(|(_, w)| w)
}

#[tauri::command]
pub async fn machine_sleep<R: Runtime>(app: AppHandle<R>, webview: Webview<R>, body: Value) -> Done {
    if let Ok(id) = id_of(&body) {
        unwatch(&app, &id);
    }
    let (id, slept) = with(app.clone(), webview, body, |m, own, _| m.sleep(own)).await?;
    remember(&app, &id, &slept)?;
    Ok(slept)
}

#[tauri::command]
pub async fn machine_stop<R: Runtime>(app: AppHandle<R>, webview: Webview<R>, body: Value) -> Done {
    if let Ok(id) = id_of(&body) {
        unwatch(&app, &id);
    }
    with(app, webview, body, |m, own, _| m.stop(own)).await.map(|_| Value::Bool(true))
}

#[tauri::command]
pub async fn machine_run<R: Runtime>(app: AppHandle<R>, webview: Webview<R>, body: Value) -> Done {
    with(app, webview, body, |m, own, b| {
        let command = text(b, "command").ok_or_else(|| fail("machine.call", "no command"))?.to_string();
        let cwd = text(b, "cwd").unwrap_or("").to_string();
        m.run(own, &command, &cwd, number(b, "timeout_ms").unwrap_or(60_000))
    })
    .await
    .map(|(_, o)| o)
}

#[tauri::command]
pub async fn machine_type<R: Runtime>(app: AppHandle<R>, webview: Webview<R>, body: Value) -> Done {
    with(app, webview, body, |m, own, b| m.type_keys(own, &bytes_of(b, "text")?)).await.map(|_| Value::Bool(true))
}

#[tauri::command]
pub async fn machine_console<R: Runtime>(app: AppHandle<R>, webview: Webview<R>, body: Value) -> Done {
    with(app, webview, body, |m, own, _| m.console(own)).await.map(|(_, c)| Value::String(String::from_utf8_lossy(&c).into_owned()))
}

#[tauri::command]
pub async fn machine_files<R: Runtime>(app: AppHandle<R>, webview: Webview<R>, body: Value) -> Done {
    with(app, webview, body, |m, own, b| m.list_files(own, text(b, "path").unwrap_or(""))).await.map(|(_, e)| e)
}

#[tauri::command]
pub async fn machine_read<R: Runtime>(app: AppHandle<R>, webview: Webview<R>, body: Value) -> Result<tauri::ipc::Response, Failure> {
    let (_, bytes) = with(app, webview, body, |m, own, b| {
        let path = text(b, "path").ok_or_else(|| fail("machine.call", "no path"))?.to_string();
        m.read_file(own, &path)?.ok_or_else(|| fail("machine.call", format!("/workspace/{path} is not there")))
    })
    .await?;
    Ok(tauri::ipc::Response::new(bytes))
}

#[tauri::command]
pub async fn machine_write<R: Runtime>(app: AppHandle<R>, webview: Webview<R>, body: Value) -> Done {
    with(app, webview, body, |m, own, b| {
        let path = text(b, "path").ok_or_else(|| fail("machine.call", "no path"))?.to_string();
        m.write_file(own, &path, &bytes_of(b, "data")?)
    })
    .await
    .map(|_| Value::Bool(true))
}

#[tauri::command]
pub async fn machine_remove<R: Runtime>(app: AppHandle<R>, webview: Webview<R>, body: Value) -> Done {
    with(app, webview, body, |m, own, b| m.remove_file(own, text(b, "path").ok_or_else(|| fail("machine.call", "no path"))?)).await.map(|(_, r)| Value::Bool(r))
}

/// The changed tiles since this plugin last looked (`whole`: the whole screen), as bytes: a header of little-endian
/// u32s (width, height, format, rectangles, pointer visible, pointer x, pointer y, hot x, hot y), the frame count and
/// the pointer image's count as u64s, each rectangle as four u32s (x, y, w, h), then their pixels in rectangle order,
/// rows top to bottom, 4 bytes a pixel.
#[tauri::command]
pub async fn machine_look<R: Runtime>(app: AppHandle<R>, webview: Webview<R>, body: Value) -> Result<tauri::ipc::Response, Failure> {
    let (_, bytes) = with(app, webview, body, |m, own, b| m.look(own, b.get("whole").and_then(Value::as_bool).unwrap_or(false))).await?;
    Ok(tauri::ipc::Response::new(bytes))
}

/// The screen pushed to the page: each time the guest finishes a frame, the changed tiles, as the bytes `machine_look`
/// gives, sent raw over `on_look` (a Tauri channel, no JSON), the first time the whole screen. The next is sent only
/// once the page says it has taken this one (`machine_watched`), so tiles that change meanwhile arrive together as the
/// newest. Every watch starts with the whole screen, and a watch that has ended sends nothing more (`Watch::gate`), so a
/// page that needs the whole screen again unwatches and watches. One watch per machine: a new one ends the last; `machine_unwatch`, a sleep or a stop ends it, and so does a
/// page that has gone. A sleeping machine is never woken by its watch.
#[tauri::command]
pub async fn machine_watch<R: Runtime>(
    app: AppHandle<R>,
    webview: Webview<R>,
    body: Value,
    on_look: tauri::ipc::Channel<tauri::ipc::InvokeResponseBody>,
) -> Done {
    let own = own(&webview);
    let (id, h) = handle(&app, &body, own)?;
    let watch = Arc::new(Watch::default());
    *watch.taken.lock().unwrap() = true;
    if let Some(old) = app.state::<Machines>().watches.lock().unwrap().insert(id.clone(), watch.clone()) {
        old.end();
    }
    std::thread::spawn(move || {
        let mut whole = true;
        while watch.wait_taken() {
            let sent = loop {
                if watch.stop.load(Ordering::Relaxed) {
                    break None;
                }
                let frames = h.lock().unwrap().frames();
                let Some(frames) = frames else {
                    std::thread::sleep(Duration::from_millis(50));
                    continue;
                };
                if !whole && !frames.wait(Duration::from_millis(100)) {
                    continue;
                }
                let _gate = watch.gate.lock().unwrap();
                if watch.stop.load(Ordering::Relaxed) {
                    break None;
                }
                match h.lock().unwrap().look_if_running(own, whole) {
                    Ok(Some(bytes)) if whole || bytes.len() >= 16 && bytes[12..16] != [0, 0, 0, 0] => {
                        // A screen with no size yet (the guest's screen is off) is no whole screen: ask for it again.
                        let sized = bytes.len() >= 4 && bytes[0..4] != [0, 0, 0, 0];
                        break Some((on_look.send(tauri::ipc::InvokeResponseBody::Raw(bytes)).is_ok(), sized));
                    }
                    Ok(_) => continue,
                    Err(_) => break None,
                }
            };
            let Some((delivered, sized)) = sent else { break };
            if !delivered {
                break;
            }
            whole &= !sized;
            if !sized {
                std::thread::sleep(Duration::from_millis(100));
            }
        }
        watch.end();
    });
    Ok(Value::Bool(true))
}

/// The page has taken the last look `machine_watch` sent.
#[tauri::command]
pub async fn machine_watched<R: Runtime>(app: AppHandle<R>, body: Value) -> Done {
    let id = id_of(&body)?;
    if let Some(w) = app.state::<Machines>().watches.lock().unwrap().get(&id) {
        w.take();
    }
    Ok(Value::Bool(true))
}

#[tauri::command]
pub async fn machine_unwatch<R: Runtime>(app: AppHandle<R>, body: Value) -> Done {
    unwatch(&app, &id_of(&body)?);
    Ok(Value::Bool(true))
}

#[tauri::command]
pub async fn machine_pointer<R: Runtime>(app: AppHandle<R>, webview: Webview<R>, body: Value) -> Result<tauri::ipc::Response, Failure> {
    let (_, bytes) = with(app, webview, body, |m, own, _| m.pointer_image(own)).await?;
    Ok(tauri::ipc::Response::new(bytes))
}

#[tauri::command]
pub async fn machine_screen<R: Runtime>(app: AppHandle<R>, webview: Webview<R>, body: Value) -> Done {
    with(app, webview, body, |m, own, b| {
        let (w, h) = (number(b, "width").unwrap_or(0), number(b, "height").unwrap_or(0));
        m.screen(own, u32::try_from(w).unwrap_or(0), u32::try_from(h).unwrap_or(0))
    })
    .await
    .map(|_| Value::Bool(true))
}

/// One event, or `events`: several in order (a viewer sends a frame's worth at once). An event is
/// `{kind: "key"|"button", code, down}`, `{kind: "move", x, y}` (0..32767 across the screen), or
/// `{kind: "wheel", dx, dy}` (120ths of a notch). The model bounds each; the first refused stops the rest.
#[tauri::command]
pub async fn machine_input<R: Runtime>(app: AppHandle<R>, webview: Webview<R>, body: Value) -> Done {
    with(app, webview, body, |m, own, b| match b.get("events").and_then(Value::as_array) {
        Some(events) => events.iter().try_for_each(|e| m.input(own, e)),
        None => m.input(own, b),
    })
    .await
    .map(|_| Value::Bool(true))
}

#[tauri::command]
pub async fn machine_forward<R: Runtime>(app: AppHandle<R>, webview: Webview<R>, body: Value) -> Done {
    with(app, webview, body, |m, own, b| {
        let port = |k: &str| number(b, k).and_then(|n| u16::try_from(n).ok());
        m.forward(own, port("guest").ok_or_else(|| fail("machine.call", "no guest port"))?, port("host").unwrap_or(0))
    })
    .await
    .map(|(_, p)| json!(p))
}

#[tauri::command]
pub async fn machine_unforward<R: Runtime>(app: AppHandle<R>, webview: Webview<R>, body: Value) -> Done {
    with(app, webview, body, |m, own, b| {
        m.unforward(own, number(b, "host").and_then(|n| u16::try_from(n).ok()).ok_or_else(|| fail("machine.call", "no host port"))?)
    })
    .await
    .map(|(_, r)| Value::Bool(r))
}

/// What a machine is made from.
pub struct Settings {
    pub store: PathBuf,
    pub scratch: PathBuf,
    /// The machine's own disk folder: its last saved disk (the mark), saved on the guest's sync and before a sleep.
    /// hologram-hv opens a cold start at that save and checks a wake against it.
    pub disk_dir: PathBuf,
    /// The machine's last sleep: a disk folder with no save yet opens as that sleep left the disk.
    pub last_sleep: Option<String>,
    pub base: (String, PathBuf),
    pub snapshot: Option<String>,
    /// The sentence for a start from the disk although it had slept (`wake_from`); 0 for none.
    pub from_disk: u64,
    pub memory_mib: u64,
    pub vcpus: u32,
    pub display: Option<(u32, u32)>,
    /// The names the guest may reach (and their subdomains), as the page gives them when the machine is made; empty is
    /// no network. hologram-hv's policy decides each connection against them (egressNeedsListing, privateRefused).
    pub allow: Vec<String>,
}

#[cfg(all(any(target_os = "linux", windows), target_arch = "x86_64"))]
mod engine {
    use std::time::Duration;

    // The one handle on either hypervisor: hologram-hv gives KVM and WHP the same surface (load_base, NativeMachine).
    #[cfg(target_os = "linux")]
    use hologram_hv::kvm as hv;
    #[cfg(windows)]
    use hologram_hv::whp as hv;
    #[cfg(target_os = "linux")]
    use hv::native::NativeMachine;
    #[cfg(windows)]
    use hv::NativeMachine;
    use hologram_hv::machine::Config;
    use hologram_hv::policy::State;
    use hologram_hv::{Input, Machine, MachineError, Snapshot, Window};
    use serde_json::{json, Value};

    use super::{fail, told, Failure, Settings, NO_MACHINE};

    /// The engine's refusal, with what its machine knows of it (read right after the refusal).
    fn failed(m: &NativeMachine, e: MachineError) -> Failure {
        told((e.code(), e.number()), [m.refused_ran, m.refused_tries, m.refused_image], e.to_string())
    }

    fn window(own: bool) -> Window {
        if own { Window::Own } else { Window::Other }
    }

    fn label(s: &str) -> Result<Snapshot, Failure> {
        Snapshot::from_bytes(s.as_bytes()).map_err(|_| fail("machine.call", format!("{s} is not a κ")))
    }

    /// Why the hypervisor cannot be used, as the person can act on it.
    #[cfg(target_os = "linux")]
    const ABSENT: &str = "This computer cannot run Linux yet: /dev/kvm is missing, or this user may not open it (the kvm group).";
    #[cfg(windows)]
    const ABSENT: &str = "This computer cannot run Linux yet: turn on Windows Hypervisor Platform in Windows Features, then restart.";

    pub fn available() -> bool {
        #[cfg(target_os = "linux")]
        return hologram_hv::kvm::KvmMachine::available();
        #[cfg(windows)]
        return hologram_hv::whp::available();
    }

    /// hologram-hv's word, with its Emulator answered as a refusal: the app leads no one to the emulated machine.
    pub fn engine(available: bool, permitted: bool) -> (&'static str, Option<&'static str>) {
        match hologram_hv::policy::engine(true, available, permitted) {
            hologram_hv::policy::Engine::Native => ("native", None),
            hologram_hv::policy::Engine::Emulator if !available => ("none", Some(ABSENT)),
            hologram_hv::policy::Engine::Emulator => ("none", Some("the person has not allowed the machine")),
        }
    }

    /// A new machine's name: 32 bytes from the system's random source (never a clock, a count or a process id), put in
    /// the store and named by the BLAKE3 of the whole bytes.
    pub fn born(store: &std::path::Path) -> Result<String, Failure> {
        let mut bytes = [0u8; 32];
        getrandom::fill(&mut bytes).map_err(|e| fail("machine.failed", format!("no random source: {e}")))?;
        let digest = *blake3::hash(&bytes).as_bytes();
        let pack = hologram_hv::pack::PackStore::shared(store).map_err(|e| fail("machine.failed", format!("{}: {e}", store.display())))?;
        pack.put_hashed(&digest, &bytes).map_err(|e| fail("machine.failed", format!("birth object: {e:?}")))?;
        Ok(format!("blake3:{}", blake3::Hash::from(digest).to_hex()))
    }

    /// The machine, and the sentence for this app's start of it from its disk though it had slept (`wake_from`), or 0.
    pub struct Handle(NativeMachine, u64);

    /// Whether the guest has finished a frame (hologram-hv's screen, waited on).
    pub struct Frames(hologram_hv::virtio::gpu::Display);

    impl Frames {
        pub fn wait(&self, limit: Duration) -> bool {
            self.0.wait(limit)
        }
    }

    impl Handle {
        pub fn new(s: Settings) -> Result<Self, Failure> {
            if !available() {
                return Err(told(super::ABSENT, NO_MACHINE, ABSENT));
            }
            let base = hologram_hv::machine::Base { disk_path: s.base.1, ..hv::load_base(&s.store, &label(&s.base.0)?).map_err(|e| told((e.code(), e.number()), NO_MACHINE, e.to_string()))? };
            // The image is this machine's own: its disk folder carries its name, and another base makes a new record, with
            // a new name and so a new folder (`rebase`).
            let cfg = Config { mem_mib: s.memory_mib, vcpus: s.vcpus, store: s.store, scratch: s.scratch, disk_dir: Some(s.disk_dir), last_sleep: s.last_sleep.as_deref().map(label).transpose()?, image: Some(base.disk), display: s.display, allow: s.allow, ..Config::default() };
            let machine = match s.snapshot {
                Some(snap) => NativeMachine::from_snapshot(cfg, base, label(&snap)?),
                None => NativeMachine::new(cfg, base),
            };
            Ok(Self(machine, s.from_disk))
        }

        pub fn state(&self) -> String {
            match self.0.state() {
                State::Asleep => "asleep",
                State::Waking => "waking",
                State::Awake | State::Running => "awake",
                State::Sleeping | State::SleepingAlone => "sleeping",
            }
            .to_string()
        }

        pub fn wake(&mut self, own: bool) -> Result<Value, Failure> {
            let asleep = self.0.state() == State::Asleep;
            let w = self.0.wake(window(own), None).map_err(|e| failed(&self.0, e))?;
            // Why Linux was started from its disk though it had slept: the engine's words, or the number of the app's.
            let from_disk = asleep && !w.restored;
            Ok(json!({ "restored": w.restored, "ms": w.ms, "fresh": self.0.fresh.filter(|_| from_disk), "from_disk": if from_disk { self.1 } else { 0 } }))
        }

        pub fn start_without_sleep(&mut self, own: bool) -> Result<Value, Failure> {
            let w = self.0.start_without_sleep(window(own)).map_err(|e| failed(&self.0, e))?;
            Ok(json!({ "restored": w.restored, "ms": w.ms, "fresh": self.0.fresh, "from_disk": 0 }))
        }

        pub fn sleep(&mut self, own: bool) -> Result<Value, Failure> {
            let left = self.0.fresh.is_some() || self.1 != 0;
            let s = self.0.sleep(window(own)).map_err(|e| failed(&self.0, e))?;
            self.1 = 0;
            Ok(json!({ "snapshot": s.label.as_str(), "left": left, "written_out": self.0.written_out, "ms": s.ms, "bytes_written": s.stats.bytes_written, "pages_hashed": s.stats.pages_hashed }))
        }

        pub fn stop(&mut self, own: bool) -> Result<(), Failure> {
            self.0.stop(window(own)).map_err(|e| failed(&self.0, e))
        }

        pub fn run(&mut self, own: bool, command: &str, cwd: &str, timeout_ms: u64) -> Result<Value, Failure> {
            let o = self.0.run(window(own), command, cwd, Duration::from_millis(timeout_ms)).map_err(|e| failed(&self.0, e))?;
            Ok(json!({ "stdout": String::from_utf8_lossy(&o.stdout), "stderr": String::from_utf8_lossy(&o.stderr), "code": o.exit_code }))
        }

        pub fn type_keys(&mut self, own: bool, bytes: &[u8]) -> Result<(), Failure> {
            self.0.type_keys(window(own), bytes).map_err(|e| failed(&self.0, e))
        }

        pub fn console(&mut self, own: bool) -> Result<Vec<u8>, Failure> {
            self.0.console(window(own)).map_err(|e| failed(&self.0, e))
        }

        pub fn listen(&self, own: bool, listener: hologram_hv::Listener) -> Result<u64, Failure> {
            self.0.listen(window(own), listener).map_err(|e| failed(&self.0, e))
        }

        pub fn list_files(&mut self, own: bool, path: &str) -> Result<Value, Failure> {
            let entries = self.0.list_files(window(own), path).map_err(|e| failed(&self.0, e))?;
            Ok(match entries {
                Some(es) => Value::Array(es.into_iter().map(|e| json!({ "name": e.name, "dir": e.dir, "bytes": e.bytes })).collect()),
                None => Value::Null,
            })
        }

        pub fn read_file(&mut self, own: bool, path: &str) -> Result<Option<Vec<u8>>, Failure> {
            self.0.read_file(window(own), path).map_err(|e| failed(&self.0, e))
        }

        pub fn write_file(&mut self, own: bool, path: &str, data: &[u8]) -> Result<(), Failure> {
            self.0.write_file(window(own), path, data).map_err(|e| failed(&self.0, e))
        }

        pub fn remove_file(&mut self, own: bool, path: &str) -> Result<bool, Failure> {
            self.0.remove_file(window(own), path).map_err(|e| failed(&self.0, e))
        }

        pub fn look(&mut self, own: bool, whole: bool) -> Result<Vec<u8>, Failure> {
            let f = self.0.look(window(own), whole).map_err(|e| failed(&self.0, e))?;
            let mut out = Vec::with_capacity(52 + f.rects.len() * 16 + f.pixels.len());
            let p = f.pointer;
            for n in [f.width, f.height, f.format, f.rects.len() as u32, u32::from(p.visible), p.x, p.y, p.hot_x, p.hot_y] {
                out.extend_from_slice(&n.to_le_bytes());
            }
            out.extend_from_slice(&f.frames.to_le_bytes());
            out.extend_from_slice(&p.image.to_le_bytes());
            for r in &f.rects {
                for n in [r.x, r.y, r.w, r.h] {
                    out.extend_from_slice(&n.to_le_bytes());
                }
            }
            out.extend_from_slice(&f.pixels);
            Ok(out)
        }

        pub fn pointer_image(&mut self, own: bool) -> Result<Vec<u8>, Failure> {
            self.0.pointer_image(window(own)).map_err(|e| failed(&self.0, e))
        }

        /// The running machine's frame signal, held apart from the handle so a wait never holds its lock.
        pub fn frames(&self) -> Option<Frames> {
            self.0.running().map(|e| Frames(e.display()))
        }

        /// `look`, only while the machine runs: a watch never wakes a sleeping machine.
        pub fn look_if_running(&mut self, own: bool, whole: bool) -> Result<Option<Vec<u8>>, Failure> {
            if self.0.running().is_none() {
                return Ok(None);
            }
            self.look(own, whole).map(Some)
        }

        pub fn screen(&mut self, own: bool, width: u32, height: u32) -> Result<(), Failure> {
            self.0.screen(window(own), width, height).map_err(|e| failed(&self.0, e))
        }

        pub fn input(&mut self, own: bool, b: &Value) -> Result<(), Failure> {
            let n = |k: &str| b.get(k).and_then(Value::as_i64);
            let u16_of = |k: &str| n(k).and_then(|v| u16::try_from(v).ok());
            let down = b.get("down").and_then(Value::as_bool).unwrap_or(false);
            let input = match b.get("kind").and_then(Value::as_str) {
                Some("key") => u16_of("code").map(|code| Input::Key { code, down }),
                Some("button") => u16_of("code").map(|code| Input::Button { code, down }),
                Some("move") => u16_of("x").zip(u16_of("y")).map(|(x, y)| Input::Move { x, y }),
                Some("wheel") => Some(Input::Wheel { dx: n("dx").and_then(|v| i32::try_from(v).ok()).unwrap_or(0), dy: n("dy").and_then(|v| i32::try_from(v).ok()).unwrap_or(0) }),
                _ => None,
            }
            .ok_or_else(|| fail("machine.call", "an input event is a key, button, move or wheel with its numbers"))?;
            self.0.input(window(own), input).map_err(|e| failed(&self.0, e))
        }

        pub fn forward(&mut self, own: bool, guest: u16, host: u16) -> Result<u16, Failure> {
            self.0.forward(window(own), guest, host).map_err(|e| failed(&self.0, e))
        }

        pub fn unforward(&mut self, own: bool, host: u16) -> Result<bool, Failure> {
            self.0.unforward(window(own), host).map_err(|e| failed(&self.0, e))
        }
    }
}

#[cfg(not(all(any(target_os = "linux", windows), target_arch = "x86_64")))]
mod engine {
    use serde_json::Value;

    use super::{fail, Failure, Settings};

    const WHY: &str = "hologram-hv has no engine on this computer yet: it runs on Linux with KVM (x86-64) and on Windows with its Hypervisor Platform";

    pub fn available() -> bool {
        false
    }

    pub fn engine(_: bool, _: bool) -> (&'static str, Option<&'static str>) {
        ("none", Some(WHY))
    }

    pub fn born(_: &std::path::Path) -> Result<String, Failure> {
        Err(fail("machine.failed", WHY))
    }

    pub enum Handle {}

    pub struct Frames;

    impl Frames {
        pub fn wait(&self, _: std::time::Duration) -> bool {
            false
        }
    }

    impl Handle {
        pub fn new(_: Settings) -> Result<Self, Failure> {
            Err(fail("machine.failed", WHY))
        }
        pub fn state(&self) -> String {
            match *self {}
        }
        pub fn wake(&mut self, _: bool) -> Result<Value, Failure> {
            match *self {}
        }
        pub fn start_without_sleep(&mut self, _: bool) -> Result<Value, Failure> {
            match *self {}
        }
        pub fn sleep(&mut self, _: bool) -> Result<Value, Failure> {
            match *self {}
        }
        pub fn stop(&mut self, _: bool) -> Result<(), Failure> {
            match *self {}
        }
        pub fn run(&mut self, _: bool, _: &str, _: &str, _: u64) -> Result<Value, Failure> {
            match *self {}
        }
        pub fn type_keys(&mut self, _: bool, _: &[u8]) -> Result<(), Failure> {
            match *self {}
        }
        pub fn console(&mut self, _: bool) -> Result<Vec<u8>, Failure> {
            match *self {}
        }
        pub fn listen(&self, _: bool, _: Box<dyn Fn(&[u8]) + Send + Sync>) -> Result<u64, Failure> {
            match *self {}
        }
        pub fn list_files(&mut self, _: bool, _: &str) -> Result<Value, Failure> {
            match *self {}
        }
        pub fn read_file(&mut self, _: bool, _: &str) -> Result<Option<Vec<u8>>, Failure> {
            match *self {}
        }
        pub fn write_file(&mut self, _: bool, _: &str, _: &[u8]) -> Result<(), Failure> {
            match *self {}
        }
        pub fn remove_file(&mut self, _: bool, _: &str) -> Result<bool, Failure> {
            match *self {}
        }
        pub fn look(&mut self, _: bool, _: bool) -> Result<Vec<u8>, Failure> {
            match *self {}
        }
        pub fn pointer_image(&mut self, _: bool) -> Result<Vec<u8>, Failure> {
            match *self {}
        }
        pub fn frames(&self) -> Option<Frames> {
            match *self {}
        }
        pub fn look_if_running(&mut self, _: bool, _: bool) -> Result<Option<Vec<u8>>, Failure> {
            match *self {}
        }
        pub fn screen(&mut self, _: bool, _: u32, _: u32) -> Result<(), Failure> {
            match *self {}
        }
        pub fn input(&mut self, _: bool, _: &Value) -> Result<(), Failure> {
            match *self {}
        }
        pub fn forward(&mut self, _: bool, _: u16, _: u16) -> Result<u16, Failure> {
            match *self {}
        }
        pub fn unforward(&mut self, _: bool, _: u16) -> Result<bool, Failure> {
            match *self {}
        }
    }
}

/// The bridge for Hologram's own origin.
pub fn bridge(home: &tauri::Url) -> String {
    BRIDGE.replace("__HOME__", &crate::browser::origin_literal(home))
}

/// `window.hologramMachine`, on Hologram's own page only: each method calls the command of its name.
pub const BRIDGE: &str = r#"(() => {
  if (location.origin !== __HOME__ || !window.__TAURI_INTERNALS__) return;
  const call = (name) => (body = {}) => window.__TAURI_INTERNALS__.invoke("machine_" + name, { body });
  const names = ["list", "prepare", "state", "wake", "sleep", "stop", "run", "type", "console", "files", "read", "write", "remove", "look", "pointer", "screen", "input", "forward", "unforward", "start_without_sleep"];
  // The console as it is written, by machine: the core calls __hologramMachineHeard(id, text).
  const heard = new Map();
  Object.defineProperty(window, "__hologramMachineHeard", { value: (id, text) => { for (const listener of heard.get(id) ?? []) listener(text); } });
  const onConsole = (id, listener) => {
    if (!heard.has(id)) heard.set(id, new Set());
    heard.get(id).add(listener);
    return () => heard.get(id)?.delete(listener);
  };
  // The image's first fetch, as it goes: the core calls __hologramMachineProgress({ stage, done, total }).
  const progress = new Set();
  Object.defineProperty(window, "__hologramMachineProgress", { value: (said) => { for (const listener of progress) listener(said); } });
  const onProgress = (listener) => { progress.add(listener); return () => progress.delete(listener); };
  // The screen pushed (machine_watch): `watch({ id }, onLook)` hands `onLook` each look's bytes as an ArrayBuffer, the
  // same bytes `look` gives, and resolves to the function that ends it. Each is acknowledged once `onLook` returns, so
  // the core sends the next, the newest tiles, only when this page has taken the last.
  const watch = async (body, onLook) => {
    const internals = window.__TAURI_INTERNALS__;
    const done = () => internals.invoke("machine_watched", { body: { id: body.id } });
    const channel = internals.transformCallback((m) => {
      if (!m || "end" in m) return;
      try { onLook(m.message); } finally { done(); }
    });
    try {
      await internals.invoke("machine_watch", { body, onLook: "__CHANNEL__:" + channel });
    } catch (error) {
      internals.unregisterCallback?.(channel);
      throw error;
    }
    return () => { internals.unregisterCallback?.(channel); return internals.invoke("machine_unwatch", { body: { id: body.id } }); };
  };
  Object.defineProperty(window, "hologramMachine", { value: Object.freeze({ ...Object.fromEntries(names.map((n) => [n, call(n)])), onConsole, onProgress, watch }) });
})();"#;

#[cfg(test)]
mod tests {
    use super::*;

    fn record(snapshot: Option<&str>, backend: Option<&str>) -> Record {
        Record { base: "b".into(), snapshot: snapshot.map(str::to_string), backend: backend.map(str::to_string), host_boot: None, name: None, left: Vec::new(), written_out: false }
    }

    #[test]
    fn a_closing_window_waits_for_a_machine_awake_and_never_for_ever() {
        let s = |n| Some(Duration::from_secs(n));
        assert!(!hold_closing(0, None, false) && !hold_closing(0, s(50), true), "nothing awake: it closes");
        assert!(hold_closing(1, None, false) && hold_closing(3, s(44), false), "one awake: it is held");
        assert!(!hold_closing(1, s(45), false), "past the limit: it closes");
        assert!(hold_closing(1, s(2), true) && !hold_closing(1, s(3), true), "a double click changes nothing, a later press ends it");
    }

    #[test]
    fn a_closing_window_lets_no_call_wake_a_machine() {
        assert!(!may_call(true, true), "asleep, and the window closes: refused");
        assert!(may_call(true, false) && may_call(false, true) && may_call(false, false), "every other call goes on");
    }

    #[test]
    fn a_call_that_waited_while_the_sleep_was_made_is_refused() {
        let (machine, closing) = (Arc::new(Mutex::new("awake")), Arc::new(Mutex::new(None)));
        let mut held = machine.lock().unwrap();
        let (m, c) = (machine.clone(), closing.clone());
        let call = std::thread::spawn(move || for_call(&m, |m| *m == "asleep", &c).map(|_| ()).is_err());
        std::thread::sleep(Duration::from_millis(100)); // the call waits for the machine by now, asked before the close
        *closing.lock().unwrap() = Some(Instant::now());
        *held = "asleep";
        drop(held);
        assert!(call.join().unwrap(), "it does not wake the machine");
    }

    #[test]
    fn each_machine_has_its_own_lasting_disk_folder() {
        let data = std::path::Path::new("data").join("machines");
        let cache = std::path::Path::new("cache").join("machines");
        let (a, b) = (disk_folder(&data, &format!("blake3:{}", "a".repeat(64))), disk_folder(&data, &format!("blake3:{}", "b".repeat(64))));
        assert_ne!(a, b);
        assert!(a.starts_with(data.join("disks")) && !a.starts_with(&cache));
        assert_eq!(a.file_name().and_then(|n| n.to_str()), Some(format!("blake3-{}", "a".repeat(64)).as_str()));
    }

    #[test]
    fn a_sleep_from_before_the_host_restarted_is_not_woken() {
        let woken = |s: &str| (Some(s.to_string()), 0);
        let slept = Record { host_boot: Some("1000".into()), ..record(Some("s"), Some("whp")) };
        assert_eq!(wake_from(&slept, None, "whp", Some("1060")).unwrap(), woken("s"));
        assert_eq!(wake_from(&slept, None, "whp", Some("9000")).unwrap(), (None, 21));
        assert_eq!(wake_from(&slept, Some("s"), "whp", Some("9000")).unwrap(), (None, 21));
        assert_eq!(wake_from(&slept, None, "whp", None).unwrap(), (None, 22), "not known is not the same start");
        let linux = Record { host_boot: Some("ab-cd".into()), ..record(Some("s"), Some("kvm")) };
        assert_eq!(wake_from(&linux, None, "kvm", Some("ab-cd")).unwrap(), woken("s"));
        assert_eq!(wake_from(&linux, None, "kvm", Some("ef-01")).unwrap(), (None, 21));
        assert!(host_boot().is_some() || !cfg!(any(windows, target_os = "linux")));
    }

    #[test]
    fn a_machine_wakes_from_its_own_backend_s_sleep_only() {
        let slept = |by: &str| Record { host_boot: Some("1000".into()), ..record(Some("s"), Some(by)) };
        assert_eq!(wake_from(&slept("kvm"), None, "kvm", Some("1000")).unwrap(), (Some("s".to_string()), 0));
        assert_eq!(wake_from(&slept("whp"), None, "kvm", Some("1000")).unwrap(), (None, 20));
        assert_eq!(wake_from(&slept("whp"), Some("s"), "kvm", Some("1000")).unwrap(), (None, 20));
        assert_eq!(wake_from(&record(None, None), None, "kvm", None).unwrap(), (None, 0), "never slept: nothing to say");
        assert_eq!(wake_from(&slept("kvm"), Some("t"), "kvm", Some("1000")).unwrap_err().code, "machine.call");
    }

    /// A folder of its own for one test, empty.
    fn scratch(name: &str) -> PathBuf {
        let dir = std::env::temp_dir().join(format!("hologram-machines-{name}-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(&dir).unwrap();
        dir
    }

    #[test]
    fn a_damaged_list_is_refused_and_left_as_it_is() {
        let dir = scratch("damaged");
        let path = dir.join("machines.json");
        assert!(read_records(&path).unwrap().is_empty(), "no list yet is no machines");
        let mut kept = HashMap::new();
        kept.insert("debian".to_string(), record(Some("s"), Some("whp")));
        write_records(&path, &kept).unwrap();
        assert_eq!(read_records(&path).unwrap(), kept);
        // A save stopped part way: the list's first half.
        let whole = std::fs::read(&path).unwrap();
        std::fs::write(&path, &whole[..whole.len() / 2]).unwrap();
        let refused = read_records(&path).unwrap_err();
        assert_eq!((refused.code.as_str(), refused.said), ("machine.list", Some([4, 1])));
        assert_eq!(refused.message, "Your Linux files could not be opened. Nothing was changed.");
        assert_eq!(std::fs::read(&path).unwrap(), &whole[..whole.len() / 2], "the damaged list is kept as it was");
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn a_save_is_written_beside_the_list_then_put_in_its_place() {
        let dir = scratch("beside");
        let path = dir.join("machines.json");
        let mut kept = HashMap::new();
        kept.insert("debian".to_string(), record(Some("s"), Some("whp")));
        write_records(&path, &kept).unwrap();
        // A stop after the new list was begun beside it, before the rename: the old list still reads whole.
        std::fs::write(dir.join("machines.json.new"), b"{\"half").unwrap();
        assert_eq!(read_records(&path).unwrap(), kept);
        let mut next = kept.clone();
        next.insert("alpine".to_string(), record(None, None));
        write_records(&path, &next).unwrap();
        assert_eq!(read_records(&path).unwrap(), next);
        assert!(!dir.join("machines.json.new").exists(), "nothing is left beside it");
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn a_record_with_a_sleep_keeps_it_when_another_base_is_named() {
        let mut slept = record(Some("s"), Some("whp"));
        let refused = rebase(&mut slept, "another").unwrap_err();
        assert_eq!((refused.code.as_str(), refused.said), ("sleep.image", Some([11, 3])));
        assert_eq!(slept, record(Some("s"), Some("whp")), "the sleep and its base are kept");
        let mut fresh = Record { name: Some("n".into()), ..record(None, None) };
        rebase(&mut fresh, "another").unwrap();
        assert_eq!(fresh, Record { base: "another".into(), ..Record::default() }, "a new record: no old name, so no old disk folder");
        let mut same = record(Some("s"), Some("whp"));
        rebase(&mut same, "b").unwrap();
        assert_eq!(same, record(Some("s"), Some("whp")));
    }

    #[test]
    fn a_person_s_linux_opens_from_its_own_base_whatever_the_release_names() {
        let mut records = HashMap::new();
        records.insert("debian".to_string(), record(Some("s"), Some("whp")));
        // A new release's page names its newer base for the same machine: the recorded one is used, nothing lost.
        let woken = record_for(&mut records, "debian", Some("newer")).unwrap();
        assert_eq!(woken, record(Some("s"), Some("whp")));
        assert_eq!(records["debian"], record(Some("s"), Some("whp")));
        assert_eq!(wake_from(&woken, None, "whp", None).unwrap(), (None, 22));
        // A machine with no record yet is made from the base the page names.
        assert_eq!(record_for(&mut records, "fresh", Some("newer")).unwrap().base, "newer");
        // And with none named and no record, it is refused and nothing is kept.
        assert_eq!(record_for(&mut records, "none", None).unwrap_err().code, "machine.call");
        assert!(!records.contains_key("none"));
    }

    #[test]
    fn ids_are_plain_names() {
        assert!(id_of(&json!({ "id": "debian-1" })).is_ok());
        for sized in [json!({ "id": "debian", "memory": 8192 }), json!({ "id": "debian", "vcpus": 8 })] {
            assert!(id_of(&sized).unwrap_err().message.starts_with("a size was asked for"), "a size is refused in words, never ignored");
        }
        for bad in [json!({}), json!({ "id": "" }), json!({ "id": "../x" }), json!({ "id": "a b" })] {
            assert_eq!(id_of(&bad).unwrap_err().code, "machine.call");
        }
    }

    #[test]
    fn bytes_are_text_or_numbers_under_256() {
        assert_eq!(bytes_of(&json!({ "d": "hi" }), "d").unwrap(), b"hi");
        assert_eq!(bytes_of(&json!({ "d": [1, 255] }), "d").unwrap(), vec![1, 255]);
        assert!(bytes_of(&json!({ "d": [256] }), "d").is_err());
    }

    #[test]
    fn every_command_is_listed() {
        let source = include_str!("machine.rs");
        for name in COMMANDS {
            assert!(source.contains(&format!("pub async fn {name}<")), "{name}");
        }
        assert_eq!(COMMANDS.len(), 23);
    }
}
