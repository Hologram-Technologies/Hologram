// The switches of Settings, kept by the app itself: six numbers, each 0 or 1, in one file of the app's own data
// folder. Which switch changes, and when, is decided by its model in the page (ui/app/src/QSet.lex.tex, the ui
// kernel's `set` word); this file only keeps what Hologram's own window hands it and gives it back, so the app has
// the values on its own side of the bridge, where a guard can be held against a page.
//
// Only Hologram's own window may read or write them (`settings.grant`). Anything kept that is not six switches is
// read as they first stand, every guard on. What this does not do: tell a person's press from a script's; any script
// running in Hologram's own window can call these commands, as it can any other.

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
    fn they_first_stand_with_every_guard_on() {
        assert_eq!(FIRST, [0, 1, 1, 0, 1, 1]);
    }
}
