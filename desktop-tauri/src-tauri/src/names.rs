//! The shell says which names are open (src/hosts.rs holds the list): `names_open` and `names_close`, for Hologram's
//! own page alone. A name is a κ and its kind (`<κ>--space`); once open, the scheme answers at its address with the
//! preview site, and at no other name. What may be opened is decided by the shell's guard, not here.

use crate::browser::{fail, Failure};
use crate::hosts::Open;
use crate::Home;
use serde_json::Value;
use tauri::{AppHandle, Manager, Runtime, Url, Webview};

/// The commands, as build.rs names them to Tauri and capabilities/names.json allows them.
pub const COMMANDS: &[&str] = &["names_open", "names_close"];

type Done = Result<Value, Failure>;

/// The name the page gave, when the caller is Hologram's own page in its own window.
fn named<R: Runtime>(app: &AppHandle<R>, webview: &Webview<R>, body: &Value) -> Result<String, Failure> {
    let home = app.state::<Home>();
    if webview.label() != "main" || !webview.url().is_ok_and(|here| crate::same_origin(&here, &home.0)) {
        return Err(fail("names.sender", "only Hologram's own page opens a name"));
    }
    body.get("name").and_then(Value::as_str).map(str::to_string).ok_or_else(|| fail("names.call", "no name given"))
}

#[tauri::command]
pub async fn names_open<R: Runtime>(app: AppHandle<R>, webview: Webview<R>, body: Value) -> Done {
    let name = named(&app, &webview, &body)?;
    if app.state::<Open>().open(&name) {
        Ok(Value::Bool(true))
    } else {
        Err(fail("names.refused", "not a name that can be opened: a κ and its kind, and no more than the most at once"))
    }
}

#[tauri::command]
pub async fn names_close<R: Runtime>(app: AppHandle<R>, webview: Webview<R>, body: Value) -> Done {
    let name = named(&app, &webview, &body)?;
    Ok(Value::Bool(app.state::<Open>().close(&name)))
}

/// The bridge Hologram's page calls, defined only on Hologram's own origin, in its top page. `__HOME__` is that origin.
const BRIDGE: &str = r#"(() => {
  if (location.origin !== __HOME__ || window.top !== window || !window.__TAURI_INTERNALS__) return;
  const tauri = window.__TAURI_INTERNALS__;
  const ask = (name) => (body) => tauri.invoke(`names_${name}`, { body: body ?? {} }).catch((error) => {
    throw Object.assign(new Error(error?.message ?? String(error)), { code: error?.code ?? "names.error" });
  });
  Object.defineProperty(window, "hologramNames", { value: Object.freeze({ open: ask("open"), close: ask("close") }) });
})()"#;

/// The bridge for this home's origin.
pub fn bridge(home: &Url) -> String {
    BRIDGE.replace("__HOME__", &crate::browser::origin_literal(home))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_commands_are_the_ones_the_build_and_the_capability_name() {
        let build = include_str!("../build.rs");
        let capability = include_str!("../capabilities/names.json");
        for name in COMMANDS {
            assert!(build.contains(&format!("\"{name}\"")), "{name} in build.rs");
            assert!(capability.contains(&format!("\"allow-{}\"", name.replace('_', "-"))), "{name} in the capability");
        }
        assert_eq!(COMMANDS.len(), 2);
    }

    #[test]
    fn the_bridge_is_for_hologram_s_own_origin_alone() {
        let home: Url = "http://hologram.localhost/agents.html".parse().unwrap();
        assert!(bridge(&home).contains(r#"location.origin !== "http://hologram.localhost""#));
    }
}
