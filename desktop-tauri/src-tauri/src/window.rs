// Hologram's window without the system's title bar (the owner, 2026-12-08: "remove the system title bar"; the window
// should feel like a browser, with the frame's tab row as the top of the window).
//
// On Windows and Linux the window has no decorations: the frame (agents.html?frame, PR 196) draws minimise, maximise
// and close at the right of its tab row, and its empty parts carry `data-tauri-drag-region`, which Tauri's own drag
// script (tauri src/window/scripts/drag.js) turns into the system's drag and, on a double click, maximise. On macOS the
// title bar is an overlay: the system keeps its own three buttons over the frame's top left, so the frame draws none and
// leaves room for them (`--frame-inset-left`).
//
// `window.hologramWindow`, on Hologram's own page in the main window only, tells the page which it is:
//   bare     true where the core took the system's title bar from the window (every desktop system here);
//   buttons  true where the page draws minimise, maximise and close (Windows, Linux), false where the system does (macOS);
//   minimize(), toggleMaximize(), close(), startDrag(): Tauri's own window commands for this window
//     (capabilities/window.json grants them to the release's own page alone).
// Nothing here decides: the core states what it did to the window, and the page draws accordingly.

/// Whether the page draws the window's buttons: everywhere the system does not.
pub const BUTTONS: bool = !cfg!(target_os = "macos");

/// The bridge for Hologram's own origin.
pub fn bridge(home: &tauri::Url) -> String {
    BRIDGE.replace("__HOME__", &crate::browser::origin_literal(home)).replace("__BUTTONS__", if BUTTONS { "true" } else { "false" })
}

/// `window.hologramWindow`, on Hologram's own top-level page in the main webview only.
pub const BRIDGE: &str = r#"(() => {
  const tauri = window.__TAURI_INTERNALS__;
  if (location.origin !== __HOME__ || window.top !== window || !tauri || tauri.metadata?.currentWebview?.label !== "main") return;
  const label = tauri.metadata.currentWindow?.label ?? "main";
  const call = (command) => () => tauri.invoke("plugin:window|" + command, { label });
  Object.defineProperty(window, "hologramWindow", { value: Object.freeze({
    bare: true,
    buttons: __BUTTONS__,
    minimize: call("minimize"),
    toggleMaximize: call("toggle_maximize"),
    close: call("close"),
    startDrag: call("start_dragging"),
  }) });
})();"#;

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_bridge_names_the_home_origin_and_leaves_no_placeholder() {
        for home in ["hologram://localhost/agents.html", "http://hologram.localhost/agents.html"] {
            let script = bridge(&home.parse().unwrap());
            assert!(!script.contains("__HOME__") && !script.contains("__BUTTONS__"), "{home}");
            let origin = home.trim_end_matches("/agents.html");
            assert!(script.contains(&format!("location.origin !== \"{origin}\"")), "{home}: {script}");
            assert!(script.contains("currentWebview?.label !== \"main\""), "only the main webview");
            assert!(script.contains(&format!("buttons: {BUTTONS}")));
        }
    }
}
