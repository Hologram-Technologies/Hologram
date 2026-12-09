// The switches of Settings, kept by the app itself: six numbers, each 0 or 1, in one file of the app's own data
// folder. Which switch changes, and when, is decided by its model in the page (ui/app/src/QSet.lex.tex, the ui
// kernel's `set` word); this file only keeps what Hologram's own window hands it and gives it back, so the app has
// the values on its own side of the bridge, where a guard can be held against a page.
//
// Only Hologram's own window may read or write them (`settings.grant`). Anything kept that is not six switches is
// read as they first stand, every guard on.
//
// A page cannot be trusted to say a person pressed: any script in Hologram's own window can call these commands. So a
// change that relaxes a guard is put to the person by the app itself, in a box of the system's that no page can draw,
// press or cover, with No as the answer Enter gives. Without a yes nothing is written (`settings.refused`). Where this
// build has no such box (anything but Windows today) a guard cannot be relaxed at all (`settings.confirm`); making a
// guard stricter, and the switches that guard nothing, need no question.

use std::path::PathBuf;

use serde_json::{json, Value};
use tauri::{AppHandle, Manager, Runtime, Webview};

use crate::browser::{fail, Failure};
use crate::Home;

type Done = Result<Value, Failure>;

/// The commands, for build.rs and capabilities/settings.json.
#[allow(dead_code)]
pub const COMMANDS: &[&str] = &["settings_get", "settings_set"];

/// How the six first stand, in the model's order (QSet.asFirst): reduce motion off, ask before Q writes on, ask
/// before every command on, agents read the Linux screen off, size from this device on, device biometrics on.
pub(crate) const FIRST: [u8; 6] = [0, 1, 1, 0, 1, 1];

fn path<R: Runtime>(app: &AppHandle<R>) -> Result<PathBuf, Failure> {
    let dir = app.path().app_data_dir().map_err(|e| fail("settings.failed", format!("no data folder: {e}")))?;
    std::fs::create_dir_all(&dir).map_err(|e| fail("settings.failed", format!("{}: {e}", dir.display())))?;
    Ok(dir.join("settings.json"))
}

/// Six switches, each 0 or 1, or nothing.
pub(crate) fn switches(value: &Value) -> Option<[u8; 6]> {
    let list = value.as_array()?;
    if list.len() != FIRST.len() {
        return None;
    }
    let mut out = FIRST;
    for (slot, v) in out.iter_mut().zip(list) {
        *slot = match v.as_u64()? {
            0 => 0,
            1 => 1,
            _ => return None,
        };
    }
    Some(out)
}

/// The switches as kept, for the core's own use: what is not there, or is not six switches, is every guard on.
#[allow(dead_code)]
pub(crate) fn kept<R: Runtime>(app: &AppHandle<R>) -> [u8; 6] {
    path(app).ok().and_then(|p| std::fs::read(p).ok()).and_then(|bytes| serde_json::from_slice::<Value>(&bytes).ok()).and_then(|v| switches(&v)).unwrap_or(FIRST)
}

/// The guards, by place in the six: what each is called on the Settings page, and the value that is its strict one.
/// Reduce motion and size from this device guard nothing.
const GUARDS: [(usize, &str, u8); 4] = [
    (1, "Ask before Q writes to your project", 1),
    (2, "Ask before every command in a machine", 1),
    (3, "Let agents read the Linux screen", 0),
    (5, "Device biometrics", 1),
];

/// The guards a change would relax: strict as kept, not strict as asked.
pub(crate) fn relaxed(kept: &[u8; 6], asked: &[u8; 6]) -> Vec<&'static str> {
    GUARDS.iter().filter(|(at, _, strict)| kept[*at] == *strict && asked[*at] != *strict).map(|(_, name, _)| *name).collect()
}

/// What the box says, for the guards a change would relax.
pub(crate) fn question(names: &[&str]) -> String {
    let mut text = String::from("Allow this change to Hologram's settings?\n");
    for name in names {
        text.push_str("\n");
        text.push_str(name);
        text.push_str(if *name == "Let agents read the Linux screen" { ": on" } else { ": off" });
    }
    text.push_str("\n\nChoose No if you did not just change this yourself.");
    text
}

#[cfg(windows)]
#[link(name = "user32")]
extern "system" {
    fn MessageBoxW(owner: *mut core::ffi::c_void, text: *const u16, caption: *const u16, kind: u32) -> i32;
}

/// The system's own yes-or-no box, above every window, No first. `Some(true)` only on Yes; `None` where this build
/// has no such box.
#[cfg(windows)]
fn confirm(text: &str) -> Option<bool> {
    const YES_NO: u32 = 0x0000_0004;
    const WARNING: u32 = 0x0000_0030;
    const NO_FIRST: u32 = 0x0000_0100;
    const TASK_MODAL: u32 = 0x0000_2000;
    const FOREGROUND: u32 = 0x0001_0000;
    const TOPMOST: u32 = 0x0004_0000;
    const YES: i32 = 6;
    let wide = |t: &str| t.encode_utf16().chain(std::iter::once(0)).collect::<Vec<u16>>();
    let (body, title) = (wide(text), wide("Hologram"));
    // The two strings outlive the call, each ends in a nought, and no owner window is named.
    let answer = unsafe { MessageBoxW(std::ptr::null_mut(), body.as_ptr(), title.as_ptr(), YES_NO | WARNING | NO_FIRST | TASK_MODAL | FOREGROUND | TOPMOST) };
    Some(answer == YES)
}

#[cfg(not(windows))]
fn confirm(_text: &str) -> Option<bool> {
    None
}

fn own<R: Runtime>(webview: &Webview<R>) -> Result<(), Failure> {
    let home = webview.state::<Home>();
    if webview.label() == "main" && webview.url().is_ok_and(|here| crate::same_origin(&here, &home.0)) {
        Ok(())
    } else {
        Err(fail("settings.grant", "only Hologram's own window holds the settings"))
    }
}

#[tauri::command]
pub async fn settings_get<R: Runtime>(app: AppHandle<R>, webview: Webview<R>, body: Value) -> Done {
    let _ = body;
    own(&webview)?;
    Ok(json!({ "switches": kept(&app) }))
}

#[tauri::command]
pub async fn settings_set<R: Runtime>(app: AppHandle<R>, webview: Webview<R>, body: Value) -> Done {
    own(&webview)?;
    let Some(now) = body.get("switches").and_then(switches) else {
        return Err(fail("settings.call", "the settings are six switches, each 0 or 1"));
    };
    let guards = relaxed(&kept(&app), &now);
    if !guards.is_empty() {
        let text = question(&guards);
        let said = tauri::async_runtime::spawn_blocking(move || confirm(&text)).await.map_err(|e| fail("settings.failed", e.to_string()))?;
        match said {
            Some(true) => {}
            Some(false) => return Err(fail("settings.refused", "the change was not allowed")),
            None => return Err(fail("settings.confirm", "this build of the app cannot ask you itself, so a guard stays on")),
        }
    }
    let file = path(&app)?;
    let bytes = serde_json::to_vec(&now).map_err(|e| fail("settings.failed", e.to_string()))?;
    std::fs::write(&file, bytes).map_err(|e| fail("settings.failed", format!("{}: {e}", file.display())))?;
    Ok(json!({ "switches": now }))
}

pub fn bridge(home: &tauri::Url) -> String {
    BRIDGE.replace("__HOME__", &crate::browser::origin_literal(home))
}

/// `window.hologramSettings`, on Hologram's own page only: `get()` and `set(switches)`, each answering the six kept.
pub const BRIDGE: &str = r#"(() => {
  if (location.origin !== __HOME__ || window.top !== window || !window.__TAURI_INTERNALS__) return;
  const call = (name) => (switches) => window.__TAURI_INTERNALS__.invoke("settings_" + name, { body: switches ? { switches } : {} }).then((answer) => answer.switches);
  Object.defineProperty(window, "hologramSettings", { value: Object.freeze({ get: call("get"), set: call("set") }) });
})()"#;

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_six_switches_each_nought_or_one_are_read() {
        assert_eq!(switches(&json!([1, 0, 0, 1, 0, 0])), Some([1, 0, 0, 1, 0, 0]));
        for bad in [json!([1, 0, 0, 1, 0]), json!([1, 0, 0, 1, 0, 0, 0]), json!([1, 0, 2, 1, 0, 0]), json!([true, 0, 0, 1, 0, 0]), json!("110100"), json!(null)] {
            assert_eq!(switches(&bad), None);
        }
    }

    #[test]
    fn only_a_guard_made_less_strict_is_asked_about() {
        assert!(relaxed(&FIRST, &FIRST).is_empty());
        // Reduce motion on, size from this device off: neither guards anything.
        assert!(relaxed(&FIRST, &[1, 1, 1, 0, 0, 1]).is_empty());
        assert_eq!(relaxed(&FIRST, &[0, 0, 1, 0, 1, 1]), vec!["Ask before Q writes to your project"]);
        assert_eq!(relaxed(&FIRST, &[0, 1, 0, 1, 1, 0]), vec!["Ask before every command in a machine", "Let agents read the Linux screen", "Device biometrics"]);
        // Made strict again: no question.
        assert!(relaxed(&[0, 0, 0, 1, 1, 0], &FIRST).is_empty());
        // Already relaxed and left so: no question.
        assert!(relaxed(&[0, 0, 1, 0, 1, 1], &[1, 0, 1, 0, 1, 1]).is_empty());
    }

    #[test]
    fn the_box_names_each_guard_and_which_way_it_goes() {
        let text = question(&["Ask before Q writes to your project", "Let agents read the Linux screen"]);
        assert!(text.contains("Ask before Q writes to your project: off"));
        assert!(text.contains("Let agents read the Linux screen: on"));
    }

    #[test]
    fn they_first_stand_with_every_guard_on() {
        assert_eq!(FIRST, [0, 1, 1, 0, 1, 1]);
    }
}
