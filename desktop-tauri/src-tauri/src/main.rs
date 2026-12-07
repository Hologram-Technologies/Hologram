// Hologram as a desktop app on Tauri v2 (docs/prompts/TAURI-GPUI-PROMPT.md, step 2a): the site in a window of its own,
// as desktop/main.cjs has it on Electron, on the system's own webview and a Rust core.
//
// The window shows Hologram's own pages and nothing else, as Hologram's window model decides
// (ui/app/src/HologramWindow.lex.tex, UI-03), linked here as LexLean's certified Rust (`hologram_window_judge`):
//   - it navigates only within Hologram's origin; a web link elsewhere opens in the person's own browser;
//   - it opens no other window: a page's request for one is sent to the person's browser the same way;
//   - the page is remote, and Tauri gives a remote page no IPC unless a capability names its URL. None does
//     (tauri.conf.json `capabilities: []`), so the page can call nothing in this core;
//   - Hologram's page may use the microphone and read the clipboard; every other device request is denied.
// This core computes only the labels the model is asked about (which scheme, whose origin, what kind of request, which
// device): that step is the host's, unproved, and tested below. It holds no decision of its own.
//
// Still to come, by step (the brief's section 8): the core's commands, each decided by the certified app words linked
// natively (step 1b's crates); the bundled shell release served by κ, so the app starts offline; the Browser pane;
// the native machine (step 2d).
//
//   cargo run --release                    the published site
//   cargo run --release -- --dev           a local build (http://localhost:4173, `node serve` in shell/)
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod window_model;

use tauri::webview::{PermissionKind, PermissionResponse};
use tauri::{Url, WebviewUrl, WebviewWindowBuilder};
use tauri_plugin_opener::OpenerExt;
use window_model::{window_judge, Answer, Device, Kind, Origin, Scheme, WindowRequest};

const SITE: &str = "https://gethologram.ai";
const DEV: &str = "http://localhost:4173";

// The labels, the host's one unproved step: whether a URL is the web's own (http or https), whose origin a page has,
// and which device it asks for. The types are the model's, generated (src/window_model.rs, tools/projections/bind.mjs).
fn scheme_of(url: Option<&Url>) -> Scheme {
    match url.map(Url::scheme) {
        Some("http" | "https") => Scheme::Web,
        _ => Scheme::Other,
    }
}

fn origin_of(url: Option<&Url>, home: &Url) -> Origin {
    match url {
        Some(url) if url.origin() == home.origin() => Origin::Hologram,
        Some(url) if url.origin().is_tuple() => Origin::Elsewhere,
        // An opaque origin (file:, data:, javascript:) is no origin at all.
        _ => Origin::None,
    }
}

fn device_of(kind: Option<&PermissionKind>) -> Device {
    match kind {
        Some(PermissionKind::Microphone) => Device::Microphone,
        Some(PermissionKind::ClipboardRead) => Device::ClipboardRead,
        _ => Device::Other,
    }
}

/// Hologram's window judge: the labels in, the certified crate's answer out.
fn judge(url: Option<&Url>, home: &Url, kind: Kind, device: Option<&PermissionKind>) -> Answer {
    window_judge(WindowRequest { scheme: scheme_of(url), origin: origin_of(url, home), kind, device: device_of(device) })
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
            let opening = home.clone();
            let asking = home.clone();
            WebviewWindowBuilder::new(app, "main", WebviewUrl::External(home.clone()))
                .title("Hologram")
                .inner_size(1480.0, 940.0)
                .min_inner_size(900.0, 600.0)
                .on_navigation(move |url| match judge(Some(url), &lock, Kind::Navigate, None) {
                    Answer::Show => true,
                    Answer::OpenElsewhere => {
                        let _ = handle.opener().open_url(url.as_str(), None::<&str>);
                        false
                    }
                    _ => false,
                })
                .on_permission_request(move |webview, kind| {
                    let page = webview.url().ok();
                    match judge(page.as_ref(), &asking, Kind::Permission, Some(&kind)) {
                        Answer::Allow => PermissionResponse::Allow,
                        _ => PermissionResponse::Deny,
                    }
                })
                // For the desktop benchmark only (bench/native/desktop.mjs): when HOLOGRAM_BENCH names a file, it is
                // written once, when the main frame has finished loading, the moment Electron's did-finish-load marks.
                .on_page_load(|_webview, payload| {
                    if payload.event() == tauri::webview::PageLoadEvent::Finished {
                        if let Some(path) = std::env::var_os("HOLOGRAM_BENCH") {
                            if !std::path::Path::new(&path).exists() {
                                let _ = std::fs::write(path, "loaded");
                            }
                        }
                    }
                })
                .on_new_window(move |url, _features| {
                    if judge(Some(&url), &opening, Kind::NewWindow, None) == Answer::OpenElsewhere {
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

    fn url(s: &str) -> Url {
        s.parse().unwrap()
    }

    const HOME: &str = "https://gethologram.ai/agents.html";

    #[test]
    fn only_hologram_s_origin_is_shown() {
        let home = url(HOME);
        let shown = |u: &str| judge(Some(&url(u)), &home, Kind::Navigate, None) == Answer::Show;
        assert!(shown("https://gethologram.ai/space.html#x"));
        assert!(!shown("https://gethologram.ai.evil.example/"));
        assert!(!shown("http://gethologram.ai/agents.html"));
        assert!(!shown("https://example.org/"));
        assert_eq!(judge(Some(&url("https://example.org/")), &home, Kind::Navigate, None), Answer::OpenElsewhere);
        assert_eq!(judge(Some(&url("file:///C:/Windows/")), &home, Kind::Navigate, None), Answer::Refuse);
        assert_eq!(judge(None, &home, Kind::Navigate, None), Answer::Refuse);
    }

    #[test]
    fn hologram_s_page_may_use_the_microphone_and_read_the_clipboard_and_nothing_else_may() {
        let home = url(HOME);
        let ours = url("https://gethologram.ai/space.html");
        let theirs = url("https://example.org/");
        let ask = |page: Option<&Url>, kind: PermissionKind| judge(page, &home, Kind::Permission, Some(&kind));
        assert_eq!(ask(Some(&ours), PermissionKind::Microphone), Answer::Allow);
        assert_eq!(ask(Some(&ours), PermissionKind::ClipboardRead), Answer::Allow);
        assert_eq!(ask(Some(&ours), PermissionKind::Camera), Answer::Deny);
        assert_eq!(ask(Some(&ours), PermissionKind::Geolocation), Answer::Deny);
        assert_eq!(ask(Some(&theirs), PermissionKind::Microphone), Answer::Deny);
        assert_eq!(ask(None, PermissionKind::Microphone), Answer::Deny);
    }

    #[test]
    fn only_web_links_leave_for_the_person_s_browser_and_no_new_window_is_shown() {
        let home = url(HOME);
        let new = |u: &str| judge(Some(&url(u)), &home, Kind::NewWindow, None);
        assert_eq!(new("https://example.org/"), Answer::OpenElsewhere);
        assert_eq!(new("https://gethologram.ai/space.html"), Answer::OpenElsewhere);
        assert_eq!(new("file:///C:/Windows/"), Answer::Refuse);
        assert_eq!(new("javascript:alert(1)"), Answer::Refuse);
    }

    /// Every request the model can be asked, against the answer its theorems and definitions give: the crate is held
    /// to the model on all 54 (two schemes, three origins, three kinds, three devices).
    #[test]
    fn the_certified_judge_answers_every_request_as_the_model_does() {
        let mut n = 0;
        for scheme in Scheme::ALL {
            for origin in Origin::ALL {
                for kind in Kind::ALL {
                    for device in Device::ALL {
                        let elsewhere_or_refuse = if scheme == Scheme::Web { Answer::OpenElsewhere } else { Answer::Refuse };
                        let want = match (kind, origin) {
                            (Kind::Navigate, Origin::Hologram) => Answer::Show,
                            (Kind::Navigate, Origin::Elsewhere) | (Kind::NewWindow, _) => elsewhere_or_refuse,
                            (Kind::Navigate, Origin::None) => Answer::Refuse,
                            (Kind::Permission, Origin::Hologram) if device != Device::Other => Answer::Allow,
                            _ => Answer::Deny,
                        };
                        assert_eq!(window_judge(WindowRequest { scheme, origin, kind, device }), want, "{scheme:?} {origin:?} {kind:?} {device:?}");
                        n += 1;
                    }
                }
            }
        }
        assert_eq!(n, 54);
    }
}
