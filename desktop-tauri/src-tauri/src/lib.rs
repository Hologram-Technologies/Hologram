// Hologram as a desktop app on Tauri v2 (docs/prompts/TAURI-GPUI-PROMPT.md, step 2a): the site in a window of its own,
// as desktop/main.cjs has it on Electron, on the system's own webview and a Rust core.
//
// The window shows Hologram's own pages and nothing else, as Hologram's window model decides
// (ui/app/src/HologramWindow.lex.tex, UI-03), linked here as LexLean's certified Rust (`hologram_window_judge`):
//   - it navigates only within Hologram's origin; a web link elsewhere opens in the person's own browser;
//   - it opens no other window: a page's request for one is sent to the person's browser the same way;
//   - a remote page (the site, any page in a Browser tab) gets no IPC: Tauri gives one none unless a capability names
//     its URL, and none does (capabilities/hologram.json names only the release's own page, local);
//   - Hologram's page may use the microphone and read the clipboard; every other device request is denied.
// This core computes only the labels the model is asked about (which scheme, whose origin, what kind of request, which
// device): that step is the host's, unproved, and tested below. It holds no decision of its own.
//
// The window opens the shell release the binary carries, served by κ on Hologram's own scheme (src/release.rs), so the
// app starts offline on the same shell the site serves; a binary built without a release opens the site.
//
// The release's page also drives Hologram's Browser (src/browser.rs): one child webview per Browser tab, each decision
// made by Hologram's Browser judge (ui/app/src/HologramBrowser.lex.tex), linked the same way. Only that page, on its
// local origin, may call those commands (capabilities/hologram.json); the site and every other page still can call
// nothing in this core.
//
// Still to come, by step (the brief's section 8): the core's other commands, each decided by the certified app words
// linked natively (step 1b's crates); the native machine (step 2d).
//
//   cargo run --release                    the release it carries (or the published site, when it carries none)
//   cargo run --release -- --site          the published site
//   cargo run --release -- --dev           a local build (http://localhost:4173, `node serve` in shell/)
// The same core on iOS and Android (step 2c): `run` is the app's entry on every OS (src/main.rs on desktop, Tauri's
// mobile entry point on phones). The Browser pane and the single window are the desktop's: a phone's system webview has
// no child webviews, and its OS keeps one instance itself.

#[cfg(desktop)]
mod browser;
mod browser_model;
#[cfg(windows)]
mod cdp;
mod links;
#[cfg(desktop)]
mod machine;
#[cfg(all(any(target_os = "linux", windows), target_arch = "x86_64"))]
mod machine_base;
mod release;
// The switches of Settings, kept on the app's own side (src/settings.rs); a phone keeps them in the page for now.
#[cfg(desktop)]
mod settings;
#[cfg(desktop)]
mod window;
mod window_model;

use tauri::webview::{PermissionKind, PermissionResponse};
use release::Release;
use std::sync::OnceLock;
use tauri::http::{header, Response, StatusCode};
use tauri::{Manager, Url, WebviewUrl, WebviewWindowBuilder};
use tauri_plugin_deep_link::DeepLinkExt;
use tauri_plugin_opener::OpenerExt;
use window_model::{window_judge, Answer, Device, Kind, Origin, Scheme, WindowRequest};

const SITE: &str = "https://gethologram.ai";
const DEV: &str = "http://localhost:4173";
/// Hologram's own scheme, which serves the release. Its pages' origin is `hologram://localhost` on macOS and Linux and
/// `http://hologram.localhost` on Windows and Android (Tauri's custom protocols).
const SCHEME: &str = "hologram";

/// The URL of a release page, as the webview reports it on this OS.
fn release_url(path: &str) -> Url {
    let base = if cfg!(any(windows, target_os = "android")) { format!("http://{SCHEME}.localhost/") } else { format!("{SCHEME}://localhost/") };
    format!("{base}{path}").parse().expect("a release page's address")
}

/// The release, opened once: the manifest Tauri embedded, held to this binary's release root.
static RELEASE: OnceLock<Option<Release>> = OnceLock::new();

/// For the desktop benchmark only (bench/native/desktop.mjs): when HOLOGRAM_BENCH names a file, the start's timeline is
/// written beside it (`<file>.timeline`), one line a step: milliseconds since `run` began, the step, and for each
/// release file served, its bytes and the microseconds it took to read and check. Nothing else reads it.
static STARTED: OnceLock<std::time::Instant> = OnceLock::new();

fn mark(step: &str) {
    let Some(marker) = std::env::var_os("HOLOGRAM_BENCH") else { return };
    let mut path = std::path::PathBuf::from(marker);
    path.as_mut_os_string().push(".timeline");
    let ms = STARTED.get().map_or(0.0, |t| t.elapsed().as_secs_f64() * 1000.0);
    use std::io::Write;
    if let Ok(mut f) = std::fs::OpenOptions::new().create(true).append(true).open(path) {
        let _ = writeln!(f, "{ms:.1} {step}");
    }
}

// The labels, the host's one unproved step: whether a URL is the web's own (http or https), whose origin a page has,
// and which device it asks for. The types are the model's, generated (src/window_model.rs, tools/projections/bind.mjs).
fn scheme_of(url: Option<&Url>) -> Scheme {
    match url.map(Url::scheme) {
        Some("http" | "https") => Scheme::Web,
        _ => Scheme::Other,
    }
}

/// The same origin as `home`: scheme, host and port. For http and https this is the URL standard's origin; for
/// Hologram's own scheme (`hologram://localhost`, whose URL origin is opaque and so equal to nothing) it is the same rule.
fn same_origin(url: &Url, home: &Url) -> bool {
    url.scheme() == home.scheme() && url.host_str() == home.host_str() && url.port_or_known_default() == home.port_or_known_default() && url.host_str().is_some()
}

fn origin_of(url: Option<&Url>, home: &Url) -> Origin {
    match url {
        Some(url) if same_origin(url, home) => Origin::Hologram,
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

/// The page a host names, when it is one of a page's own origins: page.<κ>.localhost (hologram:// on macOS and Linux)
/// or hologram.page.<κ>.localhost (its http form on Windows and Android), κ being 52 characters of lowercase base32.
fn page_of(host: Option<&str>) -> Option<&str> {
    let host = host?;
    let rest = host.strip_prefix("hologram.").unwrap_or(host);
    let kappa = rest.strip_prefix("page.")?.strip_suffix(".localhost")?;
    (kappa.len() == 52 && kappa.bytes().all(|b| b.is_ascii_lowercase() || (b'2'..=b'7').contains(&b))).then_some(kappa)
}

/// The release path a request names: a page's own origin reads only its folder, pages/<κ>/; the shell's origin reads
/// anything but pages/, so a page that shows strangers' words is never served at the shell's origin. None is 404.
fn scheme_path(host: Option<&str>, url_path: &str) -> Option<String> {
    let path = Release::path_of(url_path)?;
    match page_of(host) {
        Some(kappa) => Some(format!("pages/{kappa}/{path}")),
        None if host.is_some_and(|h| h.contains("page.")) || path.starts_with("pages/") => None,
        None => Some(path),
    }
}

fn serve_scheme(resolver: &tauri::AssetResolver<tauri::Wry>, host: Option<&str>, url_path: &str) -> Response<Vec<u8>> {
    match scheme_path(host, url_path) {
        Some(path) => serve_release(resolver, &format!("/{path}")),
        None => serve_release(resolver, "/.."),
    }
}

/// A release file as the scheme answers it: its bytes when they are the ones its κ names, else 404 (not in the
/// release) or 500 (altered), never another file in its place.
fn serve_release(resolver: &tauri::AssetResolver<tauri::Wry>, url_path: &str) -> Response<Vec<u8>> {
    let began = std::time::Instant::now();
    let response = serve_checked(resolver, url_path);
    mark(&format!("served {url_path} {} {}", response.body().len(), began.elapsed().as_micros()));
    response
}

fn serve_checked(resolver: &tauri::AssetResolver<tauri::Wry>, url_path: &str) -> Response<Vec<u8>> {
    let refuse = |status: StatusCode, why: &str| Response::builder().status(status).header(header::CONTENT_TYPE, "text/plain; charset=utf-8").body(why.as_bytes().to_vec()).unwrap();
    let Some(Some(release)) = RELEASE.get() else { return refuse(StatusCode::NOT_FOUND, "this app carries no release") };
    let Some(path) = Release::path_of(url_path) else { return refuse(StatusCode::NOT_FOUND, "not a release path") };
    if release.label(&path).is_err() {
        return refuse(StatusCode::NOT_FOUND, "not in the release");
    }
    let Some(asset) = resolver.get(path.clone()) else { return refuse(StatusCode::NOT_FOUND, "not carried") };
    match release.check(&path, &asset.bytes) {
        Ok(_) => Response::builder()
            .header(header::CONTENT_TYPE, release::content_type(&path))
            .header("X-Content-Type-Options", "nosniff")
            .body(asset.bytes)
            .unwrap(),
        Err(_) => refuse(StatusCode::INTERNAL_SERVER_ERROR, "a release file's bytes are not the ones its κ names"),
    }
}

/// For the exit test only (desktop-tauri.yml): when HOLOGRAM_PROBE names a file, the page is asked, once it has loaded,
/// whether the shell's own script ran (the agents page draws its "New chat" row), and the answer is written there.
/// With HOLOGRAM_PROBE_BROWSER naming a web page, the page then opens it in a Browser tab through the bridge, shows it,
/// and reads it as Q does (a snapshot), and says what it read.
const PROBE: &str = r#"(() => {
  const t0 = Date.now();
  const said = (answer) => { document.title = "hologram-probe:" + JSON.stringify(answer); };
  const browse = async (url) => {
    const b = window.hologramBrowser;
    if (!b) return { error: "no bridge" };
    const events = [];
    b.onEvent((e) => events.push(e.type));
    try {
      await b.open({ id: "probe", url });
      await b.show({ id: "probe", bounds: { x: 0, y: 0, width: 800, height: 600 } });
      const refused = await b.open({ id: "probe-file", url: "file:///" }).then(() => false, (e) => e.code);
      let snap = null;
      for (let i = 0; i < 80; i++) { await new Promise((d) => setTimeout(d, 250)); snap = await b.snapshot({ id: "probe" }).catch((e) => ({ error: e.code + " " + e.message })); if (snap?.yaml && snap.yaml.includes("[ref=e1]")) break; }
      const clicked = snap?.yaml?.includes("[ref=e1]") ? await b.act({ id: "probe", ref: "e1", act: "click" }).then((r) => r.ok === true || r.code, (e) => e.code) : null;
      const lines = snap?.yaml ? snap.yaml.split(String.fromCharCode(10)) : [];
      return { url: snap?.url, title: snap?.title, lines: lines.length, refs: lines.filter((l) => l.includes("[ref=e")).length, error: snap?.error, refused, clicked, events: [...new Set(events)] };
    } catch (e) { return { error: (e.code ?? "") + " " + e.message }; }
  };
  const look = () => {
    const booted = !!document.getElementById("new-chat");
    if (!booted && Date.now() - t0 <= 30000) { setTimeout(look, 250); return; }
    const answer = { booted, origin: location.origin, secure: isSecureContext, worker: typeof Worker, wasm: typeof WebAssembly, serviceWorker: !!navigator.serviceWorker, webrtc: typeof RTCPeerConnection };
    const url = __BROWSE__;
    // The machine's commands reach the page, and a machine named with no base is refused by name.
    const machine = async () => {
      const m = window.hologramMachine;
      if (!m) return { error: "no machine bridge" };
      try {
        const list = await m.list({ permitted: false });
        const refused = await m.wake({ id: "probe" }).then(() => false, (e) => e.code);
        return { backend: list.backend, available: list.available, engine: list.engine, why: list.why, console: typeof m.onConsole, refused };
      } catch (e) { return { error: (e.code ?? "") + " " + e.message }; }
    };
    machine().then((m) => (booted && url ? browse(url).then((browser) => ({ ...answer, machine: m, browser })) : { ...answer, machine: m })).then(said);
  };
  look();
})()"#;

/// Opens what a hologram: link names in Hologram's window and brings the window forward, as Electron's app did for a link
/// or a second start (desktop/main.cjs). A link to anything but a page of Hologram's origin opens nothing.
fn open_link<R: tauri::Runtime>(app: &tauri::AppHandle<R>, link: Option<&str>) {
    let Some(window) = app.get_webview_window("main") else { return };
    if let (Some(link), Some(home)) = (link, app.try_state::<Home>()) {
        if let Some(page) = links::page_of(link, &home.0) {
            let _ = window.navigate(page);
        }
    }
    #[cfg(desktop)]
    {
        let _ = window.unminimize();
        let _ = window.show();
        let _ = window.set_focus();
    }
}

/// The window's size when it is not maximised, in logical pixels: 1480 by 940, cut to the work area of the screen it
/// opens on, less a margin, so it never runs onto a second screen. The window opens maximised (the owner's decision,
/// 2026-12-08: "Maximised"); this is the size it restores to.
#[cfg(desktop)]
fn opening_size(monitor: Option<tauri::Monitor>) -> (f64, f64) {
    let Some(monitor) = monitor else { return (1480.0, 940.0) };
    let scale = monitor.scale_factor().max(0.5);
    let area = monitor.work_area().size;
    let fit = |want: f64, room: u32| want.min((f64::from(room) / scale - 48.0).max(320.0));
    (fit(1480.0, area.width), fit(940.0, area.height))
}

/// Hologram's own address: the window's home, set once at start.
pub struct Home(pub Url);

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    STARTED.get_or_init(std::time::Instant::now);
    // A wake reads every page the sleep named in behind the guest (hologram-hv PR 208), so the first open of anything
    // after a wake does not wait on the store: the owner's "must feel instant". It costs memory: the monitor holds about
    // 920 MB instead of about 270 MB (measured by the Linux desktop session, KVM). Set here, before any thread, unless
    // the person set it themselves.
    if std::env::var_os("HV_PREFETCH").is_none() {
        std::env::set_var("HV_PREFETCH", "all");
    }
    mark("run");
    let args: Vec<String> = std::env::args().collect();
    let dev = args.iter().any(|a| a == "--dev");
    let site = args.iter().any(|a| a == "--site");
    let probe = std::env::var_os("HOLOGRAM_PROBE");
    let browse = std::env::var("HOLOGRAM_PROBE_BROWSER").ok();
    let probe_script = PROBE.replace("__BROWSE__", &serde_json::to_string(&browse).unwrap());

    let builder = tauri::Builder::default();
    // One Hologram at a time: a second start (from a hologram: link, or the person opening it again) brings this
    // window forward instead. The link itself comes through the deep-link plugin's own event below.
    #[cfg(desktop)]
    let builder = builder
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| open_link(app, None)))
        .manage(browser::Tabs::default())
        .manage(machine::Machines::default())
        .invoke_handler(tauri::generate_handler![
            browser::browser_open,
            browser::browser_navigate,
            browser::browser_show,
            browser::browser_hide,
            browser::browser_back,
            browser::browser_forward,
            browser::browser_reload,
            browser::browser_close,
            browser::browser_snapshot,
            browser::browser_capture,
            browser::browser_act,
            machine::machine_list,
            machine::machine_state,
            machine::machine_wake,
            machine::machine_sleep,
            machine::machine_stop,
            machine::machine_run,
            machine::machine_type,
            machine::machine_console,
            machine::machine_files,
            machine::machine_read,
            machine::machine_write,
            machine::machine_remove,
            machine::machine_look,
            machine::machine_pointer,
            machine::machine_screen,
            machine::machine_input,
            machine::machine_forward,
            machine::machine_unforward,
            machine::machine_prepare,
            machine::machine_watch,
            machine::machine_watched,
            machine::machine_unwatch,
            settings::settings_get,
            settings::settings_set
        ]);
    builder
        .plugin(tauri_plugin_deep_link::init())
        .plugin(tauri_plugin_opener::init())
        .register_uri_scheme_protocol(SCHEME, |ctx, request| serve_scheme(&ctx.app_handle().asset_resolver(), request.uri().host(), request.uri().path()))
        .setup(move |app| {
            mark("setup");
            let release = RELEASE.get_or_init(|| {
                let root = release::ROOT?;
                let manifest = app.asset_resolver().get("release.json".to_string())?;
                Release::open(&manifest.bytes, root).ok()
            });
            let (home, url) = match release {
                Some(release) if !dev && !site => {
                    let home = release_url(&release.entry);
                    (home, WebviewUrl::CustomProtocol(format!("{SCHEME}://localhost/{}", release.entry).parse().expect("the release's entry")))
                }
                _ => {
                    let home: Url = format!("{}/agents.html", if dev { DEV } else { SITE }).parse().expect("Hologram's address");
                    (home.clone(), WebviewUrl::External(home))
                }
            };
            app.manage(Home(home.clone()));
            let handle = app.handle().clone();
            let elsewhere = handle.clone();
            let lock = home.clone();
            let opening = home.clone();
            let asking = home.clone();
            let probing = probe.clone();
            let window = WebviewWindowBuilder::new(app, "main", url).title("Hologram");
            #[cfg(desktop)]
            let (wide, tall) = opening_size(app.primary_monitor().ok().flatten());
            #[cfg(desktop)]
            let window = window.inner_size(wide, tall).min_inner_size(900.0_f64.min(wide), 600.0_f64.min(tall)).center().maximized(true).initialization_script(browser::bridge(&home)).initialization_script(machine::bridge(&home)).initialization_script(settings::bridge(&home)).initialization_script(window::bridge(&home));
            // No system title bar: the frame's tab row is the window's top (src/window.rs). On macOS the title bar is an
            // overlay that keeps the system's own three buttons; elsewhere the window has no decorations at all.
            #[cfg(all(desktop, not(target_os = "macos")))]
            let window = window.decorations(false);
            #[cfg(target_os = "macos")]
            let window = window.title_bar_style(tauri::TitleBarStyle::Overlay).hidden_title(true);
            window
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
                .on_new_window(move |url, _features| {
                    if judge(Some(&url), &opening, Kind::NewWindow, None) == Answer::OpenElsewhere {
                        let _ = elsewhere.opener().open_url(url.as_str(), None::<&str>);
                    }
                    tauri::webview::NewWindowResponse::Deny
                })
                // One hook: Tauri keeps only the last on_page_load given. When the main frame has finished loading,
                // the benchmark's marker is written (bench/native/desktop.mjs: HOLOGRAM_BENCH names a file, written
                // once, the moment Electron's did-finish-load marks), and the exit test's script runs when probing.
                .on_page_load(move |webview, payload| {
                    if !matches!(payload.event(), tauri::webview::PageLoadEvent::Finished) {
                        mark("page started");
                        return;
                    }
                    mark("page finished");
                    if let Some(path) = std::env::var_os("HOLOGRAM_BENCH") {
                        if !std::path::Path::new(&path).exists() {
                            let _ = std::fs::write(path, "loaded");
                        }
                    }
                    if probing.is_some() {
                        let _ = webview.eval(&probe_script);
                    }
                })
                .on_document_title_changed(move |_window, title| {
                    if let (Some(file), Some(answer)) = (probe.as_ref(), title.strip_prefix("hologram-probe:")) {
                        let _ = std::fs::write(file, answer);
                    }
                })
                .build()?;
            mark("window built");
            // hologram: links. Windows and Linux learn the scheme from the app itself at start (macOS from its bundle);
            // a development build leaves the person's installed app as the handler.
            #[cfg(any(windows, target_os = "linux"))]
            if !dev {
                let _ = app.deep_link().register_all();
            }
            let linked = app.handle().clone();
            app.deep_link().on_open_url(move |event| {
                for url in event.urls() {
                    open_link(&linked, Some(url.as_str()));
                }
            });
            // Started by a link: open what it names once the window is there.
            let first = app.deep_link().get_current().ok().flatten().and_then(|urls| urls.first().map(|u| u.to_string())).or_else(|| links::link_in(&args).map(str::to_string));
            if first.is_some() {
                open_link(app.handle(), first.as_deref());
            }
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("Hologram's window");
}

#[cfg(test)]
mod tests {
    #[test]
    fn a_page_is_served_only_at_its_own_origin_and_never_at_the_shells() {
        let k = "awwzs4yavajfu5gwrosr6jtwljcqrt42iicvkwixqqjt5wcy5mca";
        let page = format!("page.{k}.localhost");
        let windows = format!("hologram.page.{k}.localhost");
        assert_eq!(super::scheme_path(Some(&page), "/index.html").as_deref(), Some(format!("pages/{k}/index.html").as_str()));
        assert_eq!(super::scheme_path(Some(&windows), "/").as_deref(), Some(format!("pages/{k}/index.html").as_str()));
        assert_eq!(super::scheme_path(Some(&page), "/../agents.html"), None, "no way out of its folder");
        assert_eq!(super::scheme_path(Some("localhost"), &format!("/pages/{k}/index.html")), None, "never at the shell's origin");
        assert_eq!(super::scheme_path(Some("hologram.localhost"), "/agents.html").as_deref(), Some("agents.html"));
        assert_eq!(super::scheme_path(Some("page.short.localhost"), "/index.html"), None, "not a κ");
        assert_eq!(super::scheme_path(Some(&format!("page.{}.localhost", k.to_uppercase())), "/index.html"), None, "lowercase only");
        assert_eq!(super::scheme_path(Some(&format!("x.page.{k}.localhost")), "/index.html"), None);
    }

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
    fn the_release_s_own_pages_are_hologram_s_on_every_os() {
        for home in [url("hologram://localhost/agents.html"), url("http://hologram.localhost/agents.html")] {
            let shown = |u: &str| judge(Some(&url(u)), &home, Kind::Navigate, None) == Answer::Show;
            let base = format!("{}://{}/", home.scheme(), home.host_str().unwrap());
            assert!(shown(&format!("{base}space.html#x")), "{home}");
            assert!(!shown("hologram://elsewhere/agents.html"), "{home}");
            assert!(!shown("https://gethologram.ai/agents.html"), "{home}");
            assert!(!shown("tauri://localhost/index.html"), "{home}");
        }
        // The microphone is the release page's, as it is the site's.
        let home = url("hologram://localhost/agents.html");
        assert_eq!(judge(Some(&url("hologram://localhost/space.html")), &home, Kind::Permission, Some(&PermissionKind::Microphone)), Answer::Allow);
        assert_eq!(judge(Some(&url("hologram://other/space.html")), &home, Kind::Permission, Some(&PermissionKind::Microphone)), Answer::Deny);
        assert_eq!(release_url("agents.html").path(), "/agents.html");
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
