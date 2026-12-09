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
// Where hologram-hv has no engine yet (anything but Linux on x86-64 today; Windows through WHP is hologram-compute
// PR 202), every call is refused as `machine.failed` with that reason, never answered by a stand-in.

use std::collections::HashMap;
use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::sync::{Arc, Condvar, Mutex};
use std::time::Duration;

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
    "machine_watch", "machine_watched", "machine_unwatch", "machine_device",
];

type Done = Result<Value, Failure>;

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
}

/// One page watching a machine's screen (`machine_watch`): `stop` ends it; `taken` is whether the page has taken the
/// last look sent, so at most one is on its way and a slow page gets the newest tiles, never a queue of old ones.
#[derive(Default)]
pub struct Watch {
    /// This watch's own number, given to the page that began it: `machine_unwatch` and `machine_watched` carrying a
    /// number act on that watch only, so an unwatch that arrives after the next watch began never ends the new one.
    token: u64,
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

/// The numbers watches are given, from 1: never 0, which is what a page that names no watch sends.
static NEXT_WATCH: AtomicU64 = AtomicU64::new(1);

/// The watch a page names in its body (`token`), if it names one.
fn token_of(body: &Value) -> Option<u64> {
    body.get("token").and_then(Value::as_u64).filter(|t| *t != 0)
}

/// Whether a request that names `token` (or none) is about the watch numbered `current`.
fn names_watch(token: Option<u64>, current: u64) -> bool {
    token.is_none_or(|t| t == current)
}

fn unwatch<R: Runtime>(app: &AppHandle<R>, id: &str) {
    if let Some(w) = app.state::<Machines>().watches.lock().unwrap().remove(id) {
        w.end();
    }
}

/// The snapshot to wake from: the one the page names, else the record's own when this backend made it. The record's
/// own is not woken when the host has started again since its sleep (`boot`, this start's `host_boot`): the machine
/// then boots from its base.
pub fn wake_from(record: &Record, asked: Option<&str>, backend: &str, boot: Option<&str>) -> Result<Option<String>, Failure> {
    let restarted = matches!((record.host_boot.as_deref(), boot), (Some(then), Some(now)) if !same_boot(then, now));
    if restarted && (asked.is_none() || asked == record.snapshot.as_deref()) {
        return Ok(None);
    }
    if let Some(asked) = asked {
        if record.snapshot.as_deref() == Some(asked) && record.backend.as_deref().is_some_and(|b| b != backend) {
            return Err(fail("machine.failed", format!("{asked} was slept by {}, and this computer wakes with {backend}", record.backend.as_deref().unwrap_or("?"))));
        }
        return Ok(Some(asked.to_string()));
    }
    Ok(match (&record.snapshot, &record.backend) {
        (Some(s), Some(b)) if b == backend => Some(s.clone()),
        _ => None,
    })
}

fn folder<R: Runtime>(app: &AppHandle<R>) -> Result<PathBuf, Failure> {
    let dir = app.path().app_data_dir().map_err(|e| fail("machine.failed", format!("no data folder: {e}")))?.join("machines");
    std::fs::create_dir_all(dir.join("store")).map_err(|e| fail("machine.failed", format!("{}: {e}", dir.display())))?;
    Ok(dir)
}

fn load_records<R: Runtime>(app: &AppHandle<R>, machines: &Machines) -> Result<(), Failure> {
    let mut records = machines.records.lock().unwrap();
    if records.is_empty() {
        if let Ok(bytes) = std::fs::read(folder(app)?.join("machines.json")) {
            *records = serde_json::from_slice(&bytes).unwrap_or_default();
        }
    }
    Ok(())
}

fn save_records<R: Runtime>(app: &AppHandle<R>, machines: &Machines) -> Result<(), Failure> {
    let path = folder(app)?.join("machines.json");
    let bytes = serde_json::to_vec_pretty(&*machines.records.lock().unwrap()).map_err(|e| fail("machine.failed", e.to_string()))?;
    std::fs::write(&path, bytes).map_err(|e| fail("machine.failed", format!("{}: {e}", path.display())))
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
    if let Some(h) = machines.live.lock().unwrap().get(&id) {
        return Ok((id, h.clone()));
    }
    let record = {
        let mut records = machines.records.lock().unwrap();
        let record = records.entry(id.clone()).or_default();
        if let Some(base) = text(body, "base") {
            if record.base != base {
                *record = Record { base: base.to_string(), ..Record::default() };
            }
        }
        if record.base.is_empty() {
            records.remove(&id);
            return Err(fail("machine.call", format!("machine {id} has no base: name its base κ")));
        }
        record.clone()
    };
    let snapshot = wake_from(&record, text(body, "snapshot"), BACKEND, host_boot().as_deref())?;
    let dir = folder(app)?;
    // A base the release publishes is opened as the one this app's import made of it (machine_prepare).
    #[cfg(all(any(target_os = "linux", windows), target_arch = "x86_64"))]
    let opened = crate::machine_base::local_of(&dir, &record.base).unwrap_or_else(|| record.base.clone());
    #[cfg(not(all(any(target_os = "linux", windows), target_arch = "x86_64")))]
    let opened = record.base.clone();
    let size = match (number(body, "width"), number(body, "height")) {
        (Some(w), Some(h)) => Some((w as u32, h as u32)),
        _ => None,
    };
    let made = engine::Handle::new(Settings {
        store: dir.join("store"),
        scratch: app.path().app_cache_dir().map(|d| d.join("machines")).unwrap_or_else(|_| std::env::temp_dir()),
        base: opened,
        snapshot,
        memory_mib: number(body, "memory").unwrap_or(2048),
        vcpus: number(body, "vcpus").unwrap_or(4) as u32,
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
    machines.live.lock().unwrap().insert(id.clone(), h.clone());
    save_records(app, &machines)?;
    Ok((id, h))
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
        let mut m = h.lock().unwrap();
        work(&mut m, own, &body).map(|t| (id, t))
    })
    .await
    .map_err(|e| fail("machine.failed", e.to_string()))?
}

fn remember<R: Runtime>(app: &AppHandle<R>, id: &str, snapshot: &str) -> Result<(), Failure> {
    let machines = app.state::<Machines>();
    if let Some(r) = machines.records.lock().unwrap().get_mut(id) {
        r.snapshot = Some(snapshot.to_string());
        r.backend = Some(BACKEND.to_string());
        r.host_boot = host_boot();
    }
    save_records(app, &machines)
}

/// This device's physical memory, in bytes: all of it, and what is free for a new program now. None where this
/// build does not read it (macOS and the phones, which have no engine either).
fn host_memory() -> Option<(u64, u64)> {
    #[cfg(target_os = "linux")]
    {
        let text = std::fs::read_to_string("/proc/meminfo").ok()?;
        return meminfo(&text);
    }
    #[cfg(windows)]
    {
        // MEMORYSTATUSEX, as kernel32 lays it out: 64 bytes, its own length first.
        #[repr(C)]
        #[allow(dead_code)]
        struct Status {
            length: u32,
            load: u32,
            total_phys: u64,
            avail_phys: u64,
            total_page_file: u64,
            avail_page_file: u64,
            total_virtual: u64,
            avail_virtual: u64,
            avail_extended_virtual: u64,
        }
        #[link(name = "kernel32")]
        extern "system" {
            fn GlobalMemoryStatusEx(status: *mut Status) -> i32;
        }
        let mut status = Status { length: std::mem::size_of::<Status>() as u32, load: 0, total_phys: 0, avail_phys: 0, total_page_file: 0, avail_page_file: 0, total_virtual: 0, avail_virtual: 0, avail_extended_virtual: 0 };
        if unsafe { GlobalMemoryStatusEx(&mut status) } == 0 {
            return None;
        }
        return Some((status.total_phys, status.avail_phys));
    }
    #[allow(unreachable_code)]
    None
}

/// MemTotal and MemAvailable of /proc/meminfo, in bytes.
#[allow(dead_code)]
fn meminfo(text: &str) -> Option<(u64, u64)> {
    let kb = |name: &str| text.lines().find_map(|l| l.strip_prefix(name)?.trim().strip_suffix("kB")?.trim().parse::<u64>().ok());
    Some((kb("MemTotal:")? * 1024, kb("MemAvailable:")? * 1024))
}

/// Under this much free memory the device is short of it now: a desktop machine takes up to 3 GiB.
const SHORT_OF_MEMORY: u64 = 4 << 30;

/// What the device has, as the size word's labels are read from it (shell/fleet.mjs `sizeLabels`): memory in whole
/// GiB to the nearest (a 32 GB device reports a little under 32 GiB, and is a 32 GB device), logical processors, and
/// whether it is short of memory now. Null when the memory was not read, so the page falls back to what it can see.
fn device_answer(memory: Option<(u64, u64)>, processors: usize) -> Value {
    let Some((total, available)) = memory else { return Value::Null };
    json!({ "memoryGiB": (total + (1 << 29)) >> 30, "processors": processors, "pressure": available < SHORT_OF_MEMORY })
}

/// What this device has, read by the core: a page sees at most 8 GB of memory whatever the device has, and never what
/// is free. Read-only; it says nothing of any machine and nothing that names the person or the device.
#[tauri::command]
pub async fn machine_device<R: Runtime>(_app: AppHandle<R>, _webview: Webview<R>, _body: Value) -> Done {
    let processors = std::thread::available_parallelism().map(|n| n.get()).unwrap_or(0);
    Ok(device_answer(host_memory(), processors))
}

#[tauri::command]
pub async fn machine_list<R: Runtime>(app: AppHandle<R>, _webview: Webview<R>, body: Value) -> Done {
    let machines = app.state::<Machines>();
    load_records(&app, &machines)?;
    let records = machines.records.lock().unwrap().clone();
    // Which engine carries a machine here: hologram-hv's proved word `hvEngine` (native only in the app, where a
    // hypervisor is present and the person allowed it), asked with the page's `permitted`. The page decides nothing.
    // The app offers no emulator (the owner, 2026-12-07): where the word is not native, the answer is "none" with the
    // refusal's reason, never a way to the emulated machine. A page that does not say `permitted` did not ask which
    // engine: `engine` and `why` are then null, never a refusal it did not earn (a list read while machines ran
    // answered "the person has not allowed the machine", 2026-12-08).
    let available = engine::available();
    let (word, why) = match body.get("permitted").and_then(Value::as_bool) {
        Some(permitted) => {
            let (word, why) = engine::engine(available, permitted);
            (Some(word), why)
        }
        None => (None, None),
    };
    Ok(json!({ "backend": BACKEND, "available": available, "engine": word, "why": why, "machines": records }))
}

/// The published Linux image made ready once (src/machine_base.rs): `body.manifest` is the release's
/// machine/native-base.json. Refused before any byte is fetched where this computer has no hypervisor to run it.
#[tauri::command]
pub async fn machine_prepare<R: Runtime>(app: AppHandle<R>, _webview: Webview<R>, body: Value) -> Done {
    if !engine::available() {
        let (_, why) = engine::engine(false, true);
        return Err(fail("machine.failed", why.unwrap_or("no hypervisor here")));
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

#[tauri::command]
pub async fn machine_sleep<R: Runtime>(app: AppHandle<R>, webview: Webview<R>, body: Value) -> Done {
    if let Ok(id) = id_of(&body) {
        unwatch(&app, &id);
    }
    let (id, slept) = with(app.clone(), webview, body, |m, own, _| m.sleep(own)).await?;
    if let Some(label) = slept.get("snapshot").and_then(Value::as_str) {
        remember(&app, &id, label)?;
    }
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
    let token = NEXT_WATCH.fetch_add(1, Ordering::Relaxed);
    let watch = Arc::new(Watch { token, ..Watch::default() });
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
    Ok(json!(token))
}

/// The page has taken the last look `machine_watch` sent.
#[tauri::command]
pub async fn machine_watched<R: Runtime>(app: AppHandle<R>, body: Value) -> Done {
    let id = id_of(&body)?;
    if let Some(w) = app.state::<Machines>().watches.lock().unwrap().get(&id) {
        if names_watch(token_of(&body), w.token) {
            w.take();
        }
    }
    Ok(Value::Bool(true))
}

#[tauri::command]
pub async fn machine_unwatch<R: Runtime>(app: AppHandle<R>, body: Value) -> Done {
    // A page that names its watch ends that one only: its unwatch may be handled after the next watch has begun.
    let id = id_of(&body)?;
    let machines = app.state::<Machines>();
    let mut watches = machines.watches.lock().unwrap();
    let own = watches.get(&id).is_some_and(|w| names_watch(token_of(&body), w.token));
    let ended = if own { watches.remove(&id) } else { None };
    drop(watches);
    if let Some(w) = ended {
        w.end();
    }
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
    pub base: String,
    pub snapshot: Option<String>,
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

    use super::{fail, Failure, Settings};

    fn failed(e: MachineError) -> Failure {
        fail(e.code(), e.to_string())
    }

    fn window(own: bool) -> Window {
        if own { Window::Own } else { Window::Other }
    }

    fn label(s: &str) -> Result<Snapshot, Failure> {
        Snapshot::from_bytes(s.as_bytes()).map_err(|_| fail("machine.call", format!("{s} is not a κ")))
    }

    /// Why the hypervisor cannot be used, as the person can act on it.
    #[cfg(target_os = "linux")]
    const ABSENT: &str = "no hypervisor here: /dev/kvm is missing or not open to this user (the kvm group)";
    #[cfg(windows)]
    const ABSENT: &str = "no hypervisor here: turn on Windows Hypervisor Platform in Windows Features, then restart";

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

    pub struct Handle(NativeMachine);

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
                return Err(fail("machine.failed", ABSENT));
            }
            let base = hv::load_base(&s.store, &label(&s.base)?).map_err(failed)?;
            let cfg = Config { mem_mib: s.memory_mib, vcpus: s.vcpus, store: s.store, scratch: s.scratch, display: s.display, allow: s.allow, ..Config::default() };
            Ok(Self(match s.snapshot {
                Some(snap) => NativeMachine::from_snapshot(cfg, base, label(&snap)?),
                None => NativeMachine::new(cfg, base),
            }))
        }

        pub fn state(&self) -> String {
            match self.0.state() {
                State::Asleep => "asleep",
                State::Waking => "waking",
                State::Awake => "awake",
                State::Sleeping => "sleeping",
            }
            .to_string()
        }

        pub fn wake(&mut self, own: bool) -> Result<Value, Failure> {
            let w = self.0.wake(window(own), None).map_err(failed)?;
            Ok(json!({ "restored": w.restored, "ms": w.ms }))
        }

        pub fn sleep(&mut self, own: bool) -> Result<Value, Failure> {
            let s = self.0.sleep(window(own)).map_err(failed)?;
            Ok(json!({ "snapshot": s.label.as_str(), "ms": s.ms, "bytes_written": s.stats.bytes_written, "pages_hashed": s.stats.pages_hashed }))
        }

        pub fn stop(&mut self, own: bool) -> Result<(), Failure> {
            self.0.stop(window(own)).map_err(failed)
        }

        pub fn run(&mut self, own: bool, command: &str, cwd: &str, timeout_ms: u64) -> Result<Value, Failure> {
            let o = self.0.run(window(own), command, cwd, Duration::from_millis(timeout_ms)).map_err(failed)?;
            Ok(json!({ "stdout": String::from_utf8_lossy(&o.stdout), "stderr": String::from_utf8_lossy(&o.stderr), "code": o.exit_code }))
        }

        pub fn type_keys(&mut self, own: bool, bytes: &[u8]) -> Result<(), Failure> {
            self.0.type_keys(window(own), bytes).map_err(failed)
        }

        pub fn console(&mut self, own: bool) -> Result<Vec<u8>, Failure> {
            self.0.console(window(own)).map_err(failed)
        }

        pub fn listen(&self, own: bool, listener: hologram_hv::Listener) -> Result<u64, Failure> {
            self.0.listen(window(own), listener).map_err(failed)
        }

        pub fn list_files(&mut self, own: bool, path: &str) -> Result<Value, Failure> {
            let entries = self.0.list_files(window(own), path).map_err(failed)?;
            Ok(match entries {
                Some(es) => Value::Array(es.into_iter().map(|e| json!({ "name": e.name, "dir": e.dir, "bytes": e.bytes })).collect()),
                None => Value::Null,
            })
        }

        pub fn read_file(&mut self, own: bool, path: &str) -> Result<Option<Vec<u8>>, Failure> {
            self.0.read_file(window(own), path).map_err(failed)
        }

        pub fn write_file(&mut self, own: bool, path: &str, data: &[u8]) -> Result<(), Failure> {
            self.0.write_file(window(own), path, data).map_err(failed)
        }

        pub fn remove_file(&mut self, own: bool, path: &str) -> Result<bool, Failure> {
            self.0.remove_file(window(own), path).map_err(failed)
        }

        pub fn look(&mut self, own: bool, whole: bool) -> Result<Vec<u8>, Failure> {
            let f = self.0.look(window(own), whole).map_err(failed)?;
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
            self.0.pointer_image(window(own)).map_err(failed)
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
            self.0.screen(window(own), width, height).map_err(failed)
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
            self.0.input(window(own), input).map_err(failed)
        }

        pub fn forward(&mut self, own: bool, guest: u16, host: u16) -> Result<u16, Failure> {
            self.0.forward(window(own), guest, host).map_err(failed)
        }

        pub fn unforward(&mut self, own: bool, host: u16) -> Result<bool, Failure> {
            self.0.unforward(window(own), host).map_err(failed)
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
  const names = ["list", "prepare", "state", "wake", "sleep", "stop", "run", "type", "console", "files", "read", "write", "remove", "look", "pointer", "screen", "input", "forward", "unforward", "device"];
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
  // Said once, in the console, when this page's policy refuses Tauri's own channel: every call then takes the slower
  // postMessage way, and raw bytes come as lists of numbers. The policy should admit ipc: and http://ipc.localhost.
  let fellBack = false;
  addEventListener("securitypolicyviolation", (e) => {
    if (fellBack || !/^(ipc:|http:\/\/ipc\.localhost)/.test(String(e.blockedURI))) return;
    fellBack = true;
    console.error("Hologram: this page's connect-src refuses Tauri's channel (" + e.blockedURI + "); the app falls back to postMessage. Admit ipc: and http://ipc.localhost.");
  });
  Object.defineProperty(window, "__hologramMachineProgress", { value: (said) => { for (const listener of progress) listener(said); } });
  const onProgress = (listener) => { progress.add(listener); return () => progress.delete(listener); };
  // The screen pushed (machine_watch): `watch({ id }, onLook)` hands `onLook` each look's bytes as an ArrayBuffer, the
  // same bytes `look` gives, and resolves to the function that ends it. Each is acknowledged once `onLook` returns, so
  // the core sends the next, the newest tiles, only when this page has taken the last.
  const watch = async (body, onLook) => {
    const internals = window.__TAURI_INTERNALS__;
    let token = 0; // this watch's own number, once the core has given it: 0 names no watch
    const done = () => internals.invoke("machine_watched", { body: { id: body.id, token } });
    const channel = internals.transformCallback((m) => {
      if (!m || "end" in m) return;
      // Over Tauri's channel a look is an ArrayBuffer. Where the page's connect-src refuses that channel, Tauri falls
      // back to postMessage and the same bytes come as a list of numbers: they are handed on as the ArrayBuffer they are.
      const look = Array.isArray(m.message) ? Uint8Array.from(m.message).buffer : m.message;
      try { onLook(look); } catch (error) { console.error("Hologram: the page's onLook threw on a look of machine " + body.id + ":", error); } finally { done(); }
    });
    try {
      token = Number(await internals.invoke("machine_watch", { body, onLook: "__CHANNEL__:" + channel })) || 0;
    } catch (error) {
      internals.unregisterCallback?.(channel);
      throw error;
    }
    return () => { internals.unregisterCallback?.(channel); return internals.invoke("machine_unwatch", { body: { id: body.id, token } }); };
  };
  Object.defineProperty(window, "hologramMachine", { value: Object.freeze({ ...Object.fromEntries(names.map((n) => [n, call(n)])), onConsole, onProgress, watch }) });
})();"#;

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_device_is_told_in_whole_gib_and_short_of_memory_under_four_free() {
        let gib = 1u64 << 30;
        // A 32 GB device as Windows reports it: a little under 32 GiB, 20 GiB free.
        assert_eq!(device_answer(Some((32 * gib - 200 * (1 << 20), 20 * gib)), 12), json!({ "memoryGiB": 32, "processors": 12, "pressure": false }));
        assert_eq!(device_answer(Some((16 * gib, 4 * gib - 1)), 8)["pressure"], json!(true));
        assert_eq!(device_answer(Some((16 * gib, 4 * gib)), 8)["pressure"], json!(false));
        // Memory not read: nothing is told, so the page keeps its own view.
        assert_eq!(device_answer(None, 8), Value::Null);
        assert_eq!(meminfo("MemTotal:       32734240 kB
MemFree:  1 kB
MemAvailable:   20971520 kB
"), Some((32734240 * 1024, 20971520 * 1024)));
        assert_eq!(meminfo("MemTotal: 1 kB
"), None);
    }

    #[test]
    fn an_unwatch_that_names_an_older_watch_leaves_the_new_one() {
        // The page unwatched watch 7 and began watch 8; the unwatch is handled second.
        assert!(!names_watch(token_of(&json!({ "id": "m", "token": 7 })), 8));
        assert!(names_watch(token_of(&json!({ "id": "m", "token": 8 })), 8));
        // A page that names no watch (an older page, or one whose watch never answered) ends whichever there is.
        assert!(names_watch(token_of(&json!({ "id": "m" })), 8));
        assert!(names_watch(token_of(&json!({ "id": "m", "token": 0 })), 8));
        assert!(NEXT_WATCH.load(Ordering::Relaxed) >= 1);
    }

    fn record(snapshot: Option<&str>, backend: Option<&str>) -> Record {
        Record { base: "b".into(), snapshot: snapshot.map(str::to_string), backend: backend.map(str::to_string), host_boot: None }
    }

    #[test]
    fn a_sleep_from_before_the_host_restarted_is_not_woken() {
        let slept = Record { host_boot: Some("1000".into()), ..record(Some("s"), Some("whp")) };
        assert_eq!(wake_from(&slept, None, "whp", Some("1060")).unwrap(), Some("s".to_string()));
        assert_eq!(wake_from(&slept, None, "whp", Some("9000")).unwrap(), None);
        assert_eq!(wake_from(&slept, Some("s"), "whp", Some("9000")).unwrap(), None);
        assert_eq!(wake_from(&slept, None, "whp", None).unwrap(), Some("s".to_string()));
        let linux = Record { host_boot: Some("ab-cd".into()), ..record(Some("s"), Some("kvm")) };
        assert_eq!(wake_from(&linux, None, "kvm", Some("ab-cd")).unwrap(), Some("s".to_string()));
        assert_eq!(wake_from(&linux, None, "kvm", Some("ef-01")).unwrap(), None);
        assert!(host_boot().is_some() || !cfg!(any(windows, target_os = "linux")));
    }

    #[test]
    fn a_machine_wakes_from_its_own_backend_s_sleep_only() {
        assert_eq!(wake_from(&record(Some("s"), Some("kvm")), None, "kvm", None).unwrap(), Some("s".to_string()));
        assert_eq!(wake_from(&record(Some("s"), Some("whp")), None, "kvm", None).unwrap(), None);
        assert_eq!(wake_from(&record(None, None), None, "kvm", None).unwrap(), None);
        assert_eq!(wake_from(&record(Some("s"), Some("whp")), Some("s"), "kvm", None).unwrap_err().code, "machine.failed");
        assert_eq!(wake_from(&record(Some("s"), Some("kvm")), Some("t"), "kvm", None).unwrap(), Some("t".to_string()));
    }

    #[test]
    fn ids_are_plain_names() {
        assert!(id_of(&json!({ "id": "debian-1" })).is_ok());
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
