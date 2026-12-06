// Hologram as a desktop app on Tauri v2 (docs/prompts/TAURI-GPUI-PROMPT.md, step 2a): the site in a window of its own,
// as desktop/main.cjs has it on Electron, on the system's own webview and a Rust core.
//
// The window shows Hologram's own pages and nothing else:
//   - it navigates only within Hologram's origin; a link elsewhere opens in the person's own browser;
//   - it opens no other window: a page's request for one is sent to the person's browser the same way;
//   - the page is remote, and Tauri gives a remote page no IPC unless a capability names its URL. None does
//     (tauri.conf.json `capabilities: []`), so the page can call nothing in this core;
//   - Hologram's page may use the microphone and read the clipboard; every other device request is denied (may_use).
//
// Still to come, by step (the brief's section 8): the core's commands, each decided by the certified app words linked
// natively (step 1b's crates); the bundled shell release served by κ, so the app starts offline; the Browser pane;
// the native machine (step 2d).
//
//   cargo run --release                    the published site
//   cargo run --release -- --dev           a local build (http://localhost:4173, `node serve` in shell/)
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use tauri::webview::{PermissionKind, PermissionResponse};
use tauri::{Url, WebviewUrl, WebviewWindowBuilder};
use tauri_plugin_opener::OpenerExt;

const SITE: &str = "https://gethologram.ai";
const DEV: &str = "http://localhost:4173";

/// Whether a page may be shown in Hologram's window: only Hologram's own origin.
fn is_hologram(url: &Url, home: &Url) -> bool {
    url.origin() == home.origin()
}

/// Whether a link may be handed to the person's own browser: only the web's own schemes.
fn is_web(url: &Url) -> bool {
    matches!(url.scheme(), "http" | "https")
}

/// What a page may use of the device: Hologram's own page the microphone (voice) and reading the clipboard, as the
/// Electron app grants it (desktop/main.cjs HOLOGRAM_MAY); every other request, and any page that is not Hologram's,
/// is denied, never left to a prompt.
fn may_use(page: Option<&Url>, home: &Url, kind: PermissionKind) -> PermissionResponse {
    let ours = page.is_some_and(|url| is_hologram(url, home));
    if ours && matches!(kind, PermissionKind::Microphone | PermissionKind::ClipboardRead) {
        PermissionResponse::Allow
    } else {
        PermissionResponse::Deny
    }
}

fn main() {
    let dev = std::env::args().any(|a| a == "--dev");
    let home: Url = format!("{}/agents.html", if dev { DEV } else { SITE })
        .parse()
        .expect("Hologram's address");

    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .setup(move |app| {
            let handle = app.handle().clone();
            let elsewhere = handle.clone();
            let lock = home.clone();
            let asking = home.clone();
            WebviewWindowBuilder::new(app, "main", WebviewUrl::External(home.clone()))
                .title("Hologram")
                .inner_size(1480.0, 940.0)
                .min_inner_size(900.0, 600.0)
                .on_navigation(move |url| {
                    if is_hologram(url, &lock) {
                        return true;
                    }
                    if is_web(url) {
                        let _ = handle.opener().open_url(url.as_str(), None::<&str>);
                    }
                    false
                })
                .on_permission_request(move |webview, kind| may_use(webview.url().ok().as_ref(), &asking, kind))
                .on_new_window(move |url, _features| {
                    if is_web(&url) {
                        let _ = elsewhere.opener().open_url(url.as_str(), None::<&str>);
                    }
                    tauri::webview::NewWindowResponse::Deny
                })
                .build()?;
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("Hologram's window");
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_hologram_s_origin_is_shown() {
        let home: Url = "https://gethologram.ai/agents.html".parse().unwrap();
        assert!(is_hologram(&"https://gethologram.ai/space.html#x".parse().unwrap(), &home));
        assert!(!is_hologram(&"https://gethologram.ai.evil.example/".parse().unwrap(), &home));
        assert!(!is_hologram(&"http://gethologram.ai/agents.html".parse().unwrap(), &home));
        assert!(!is_hologram(&"https://example.org/".parse().unwrap(), &home));
    }

    #[test]
    fn hologram_s_page_may_use_the_microphone_and_read_the_clipboard_and_nothing_else_may() {
        let home: Url = "https://gethologram.ai/agents.html".parse().unwrap();
        let ours: Url = "https://gethologram.ai/space.html".parse().unwrap();
        let theirs: Url = "https://example.org/".parse().unwrap();
        assert_eq!(may_use(Some(&ours), &home, PermissionKind::Microphone), PermissionResponse::Allow);
        assert_eq!(may_use(Some(&ours), &home, PermissionKind::ClipboardRead), PermissionResponse::Allow);
        assert_eq!(may_use(Some(&ours), &home, PermissionKind::Camera), PermissionResponse::Deny);
        assert_eq!(may_use(Some(&ours), &home, PermissionKind::Geolocation), PermissionResponse::Deny);
        assert_eq!(may_use(Some(&theirs), &home, PermissionKind::Microphone), PermissionResponse::Deny);
        assert_eq!(may_use(None, &home, PermissionKind::Microphone), PermissionResponse::Deny);
    }

    #[test]
    fn only_web_links_leave_for_the_person_s_browser() {
        assert!(is_web(&"https://example.org/".parse().unwrap()));
        assert!(!is_web(&"file:///C:/Windows/".parse().unwrap()));
        assert!(!is_web(&"javascript:alert(1)".parse().unwrap()));
    }
}
