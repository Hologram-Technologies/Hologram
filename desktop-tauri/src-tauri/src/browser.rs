// Hologram's Browser in the Tauri app: one child webview per Browser tab, inside Hologram's window, as
// desktop/browser-views.cjs has it on Electron. The page (shell/agents-aside.mjs) owns the tabs and the address bar and
// calls `window.hologramBrowser` (BRIDGE below, the same calls as desktop/preload.cjs); it tells this file where each
// tab's page is on screen, and this file places that tab's webview there.
//
// What a tab may do is decided by Hologram's Browser judge (ui/app/src/HologramBrowser.lex.tex), linked as LexLean's
// certified Rust (`hologram_browser_judge`), whose theorems say: no page but the web's ever loads, no page is ever given
// a device, a popup is a Hologram tab or nothing, Q never goes to a host the person did not grant, and a tainted Q asks
// the person first. This file computes only the labels the judge is asked about; it holds no decision of its own.
//
// Only Hologram's own page drives the Browser. Three locks say so, each enough alone:
//   - the capability (capabilities/hologram.json) names only the webview labelled "main", and only on its local
//     release origin, so Tauri refuses these commands from any other page, a tab's included;
//   - each command checks again that its caller is that webview on that origin (`hologram_s`);
//   - the bridge is defined only on that origin.
// Each tab is kept apart from Hologram's own storage: a profile of its own (WebView2 on Windows, WKWebsiteDataStore on
// macOS), a data directory of its own on Linux.
//
// Q's hands: on Windows, WebView2's own DevTools protocol (src/cdp.rs), as Electron's are Chromium's: the engine's
// accessibility tree, and trusted input. On macOS and Linux, whose system webviews have no such protocol, the page agent
// (src/browser_agent.js) run in the tab: the same snapshot read from the DOM, and DOM events. Both answer alike.
use crate::Home;
use crate::browser_model::{browser_judge, Answer, BrowserRequest, Host, Kind, Scheme, Taint, Who};
use serde_json::{json, Value};
use std::collections::HashMap;
use std::sync::{mpsc, Mutex};
use std::time::Duration;
use tauri::webview::{NewWindowResponse, PageLoadEvent, PermissionResponse};
use tauri::{AppHandle, LogicalPosition, LogicalSize, Manager, Runtime, Url, Webview, WebviewBuilder, WebviewUrl};

/// The page agent, a function expression the core calls with one request.
const AGENT: &str = include_str!("browser_agent.js");
/// The reader of a tab's structured data (browser_data): read-only, returns a JSON string.
pub(crate) const DATA: &str = include_str!("browser_data.js");

/// The commands, as build.rs names them to Tauri and capabilities/hologram.json allows them.
pub const COMMANDS: &[&str] = &[
    "browser_open", "browser_navigate", "browser_show", "browser_hide", "browser_back", "browser_forward", "browser_reload", "browser_close", "browser_snapshot", "browser_act", "browser_data",
];

/// A tab's own profile: every tab shares it, and nothing of Hologram's own page is in it.
const PROFILE: [u8; 16] = *b"hologram-web-tab";

/// A refusal as the page reads it: `error.code` and `error.message`, as Electron's bridge throws them.
#[derive(Debug, serde::Serialize)]
pub(crate) struct Failure {
    pub(crate) code: String,
    pub(crate) message: String,
}

pub(crate) fn fail(code: &str, message: impl Into<String>) -> Failure {
    Failure { code: code.into(), message: message.into() }
}

type Done = Result<Value, Failure>;

/// The Browser's tabs: the page's tab id to its webview's label.
#[derive(Default)]
pub struct Tabs {
    labels: Mutex<HashMap<String, String>>,
    /// Each tab's refs from its last snapshot, when the engine's own protocol is the hands (Windows): ref to the
    /// element's backend node.
    #[cfg_attr(not(windows), allow(dead_code))]
    refs: Mutex<HashMap<String, HashMap<String, i64>>>,
    next: Mutex<u64>,
}

// ---- the labels, the host's one unproved step -------------------------------------------------------------------------

pub fn scheme_of(url: &Url) -> Scheme {
    match url.scheme() {
        "http" | "https" => Scheme::Web,
        _ => Scheme::Other,
    }
}

fn who_of(who: Option<&str>) -> Who {
    match who {
        Some("q") => Who::Q,
        Some("page") => Who::Page,
        _ => Who::Person,
    }
}

/// The judge for one request: the labels in, the certified crate's answer out.
pub fn judge(url: &Url, who: Who, granted: bool, tainted: bool, kind: Kind) -> Answer {
    browser_judge(BrowserRequest {
        scheme: scheme_of(url),
        who,
        host: if granted { Host::Granted } else { Host::Other },
        taint: if tainted { Taint::Tainted } else { Taint::Clean },
        kind,
    })
}

/// Whether the caller is Hologram's own page: the webview labelled "main", on Hologram's origin.
fn hologram_s<R: Runtime>(webview: &Webview<R>, home: &Url) -> Result<(), Failure> {
    let here = webview.url().map_err(|_| fail("browser.sender", "no address"))?;
    if webview.label() == "main" && crate::same_origin(&here, home) {
        Ok(())
    } else {
        Err(fail("browser.sender", "only Hologram's own page drives its Browser"))
    }
}

fn id_of(body: &Value) -> Result<String, Failure> {
    match body.get("id") {
        Some(Value::String(s)) => Ok(s.clone()),
        Some(Value::Number(n)) => Ok(n.to_string()),
        _ => Err(fail("browser.tab", "no Browser tab named")),
    }
}

fn tab<R: Runtime>(app: &AppHandle<R>, tabs: &Tabs, id: &str) -> Result<Webview<R>, Failure> {
    let label = tabs.labels.lock().unwrap().get(id).cloned();
    label.and_then(|l| app.get_webview(&l)).ok_or_else(|| fail("browser.tab", format!("no Browser tab {id}")))
}

/// Tells Hologram's page one thing about a tab, as Electron's `browser:event` does.
fn tell<R: Runtime>(app: &AppHandle<R>, body: Value) {
    if let Some(main) = app.get_webview("main") {
        let _ = main.eval(format!("window.__hologramBrowserHeard?.({body})"));
    }
}

/// Runs the page agent in a tab and reads back its answer (a JSON string the script returns).
async fn agent<R: Runtime>(webview: &Webview<R>, request: Value) -> Done {
    evaluate(webview, format!("{AGENT}({request})")).await
}

/// Runs a script in a tab's page and reads back its value, itself a JSON string.
async fn evaluate<R: Runtime>(webview: &Webview<R>, script: String) -> Done {
    let (sent, said) = mpsc::sync_channel::<String>(1);
    webview
        .eval_with_callback(script, move |answer| {
            let _ = sent.try_send(answer);
        })
        .map_err(|e| fail("hands.error", e.to_string()))?;
    let answer = tauri::async_runtime::spawn_blocking(move || said.recv_timeout(Duration::from_secs(15)))
        .await
        .map_err(|e| fail("hands.error", e.to_string()))?
        .map_err(|_| fail("hands.timeout", "the page did not answer"))?;
    // The engine gives the script's value as JSON; the agent's value is itself a JSON string.
    let value: Value = serde_json::from_str(&answer).map_err(|e| fail("hands.error", e.to_string()))?;
    match value {
        Value::String(inner) => serde_json::from_str(&inner).map_err(|e| fail("hands.error", e.to_string())),
        Value::Null => Err(fail("hands.error", "the page's script did not run")),
        other => Ok(other),
    }
}

/// Tells the page where a tab is: its address, title, whether it is loading, and whether it can go back or forward.
fn tell_page<R: Runtime>(app: &AppHandle<R>, webview: &Webview<R>, id: &str, loading: bool) {
    let app = app.clone();
    let webview = webview.clone();
    let id = id.to_string();
    tauri::async_runtime::spawn(async move {
        let page = agent(&webview, json!({ "op": "page" })).await.unwrap_or_else(|_| json!({}));
        let url = webview.url().map(|u| u.to_string()).unwrap_or_default();
        let title = page.get("title").cloned().unwrap_or(Value::String(String::new()));
        tell(&app, json!({ "id": id, "type": "page", "url": url, "title": title, "loading": loading, "back": page.get("back").cloned().unwrap_or(Value::Bool(false)), "forward": page.get("forward").cloned().unwrap_or(Value::Bool(false)) }));
    });
}

fn make<R: Runtime>(app: &AppHandle<R>, tabs: &Tabs, id: &str, url: Url) -> Result<Webview<R>, Failure> {
    let window = app.get_window("main").ok_or_else(|| fail("browser.tab", "no Hologram window"))?;
    let label = {
        let mut next = tabs.next.lock().unwrap();
        *next += 1;
        format!("tab-{next}")
    };
    let (opening, loading, titled) = (app.clone(), app.clone(), app.clone());
    let (id1, id2, id3) = (id.to_string(), id.to_string(), id.to_string());
    let mut builder = WebviewBuilder::new(&label, WebviewUrl::External(url))
        .profile_identifier(PROFILE)
        // A page going somewhere by itself (a link in it, a redirect) is the page's navigation: the judge decides it.
        .on_navigation(|url| judge(url, Who::Page, true, false, Kind::Navigate) == Answer::Allow)
        // A popup is never a free window: it becomes a Hologram tab (the page opens it), or nothing.
        .on_new_window(move |url, _features| {
            if judge(&url, Who::Page, true, false, Kind::Popup) == Answer::Tab {
                tell(&opening, json!({ "id": id1, "type": "popup", "url": url.as_str() }));
            }
            NewWindowResponse::Deny
        })
        // Device permissions (camera, microphone, location, notifications…): a page asks, the judge refuses. Always.
        .on_permission_request(move |webview, _kind| {
            let page = webview.url().unwrap_or_else(|_| "about:blank".parse().unwrap());
            match judge(&page, Who::Page, true, false, Kind::Permission) {
                Answer::Allow => PermissionResponse::Allow,
                _ => PermissionResponse::Deny,
            }
        })
        .on_page_load(move |webview, payload| tell_page(&loading, &webview, &id2, matches!(payload.event(), PageLoadEvent::Started)))
        .on_document_title_changed(move |webview, _title| tell_page(&titled, &webview, &id3, false));
    if cfg!(target_os = "linux") {
        if let Ok(dir) = app.path().app_local_data_dir() {
            builder = builder.data_directory(dir.join("web"));
        }
    }
    let webview = window.add_child(builder, LogicalPosition::new(0.0, 0.0), LogicalSize::new(1.0, 1.0)).map_err(|e| fail("browser.tab", e.to_string()))?;
    let _ = webview.hide();
    tabs.labels.lock().unwrap().insert(id.to_string(), label);
    Ok(webview)
}

/// Goes to a URL in a tab, making the tab if it is new, when the judge allows it.
fn go<R: Runtime>(app: &AppHandle<R>, tabs: &Tabs, body: &Value, who: Who, granted: bool, tainted: bool) -> Done {
    let id = id_of(body)?;
    let raw = body.get("url").and_then(Value::as_str).unwrap_or_default();
    let url: Url = raw.parse().map_err(|_| fail("browser.refuse", format!("{raw}: not opened")))?;
    match judge(&url, who, granted, tainted, Kind::Navigate) {
        Answer::Allow => {}
        Answer::Ask => return Err(fail("browser.ask", format!("{url}: the person's yes is needed"))),
        _ => return Err(fail("browser.refuse", format!("{url}: not opened"))),
    }
    match tab(app, tabs, &id) {
        Ok(webview) => webview.navigate(url.clone()).map_err(|e| fail("browser.tab", e.to_string()))?,
        Err(_) => {
            make(app, tabs, &id, url.clone())?;
        }
    }
    Ok(json!({ "url": url.as_str() }))
}

// ---- what Hologram's page asks ------------------------------------------------------------------------------------------
// Each command is async: a child webview is made on the main thread, which a command run there would wait on forever.

macro_rules! guarded {
    ($webview:ident, $app:ident) => {
        hologram_s(&$webview, &$app.state::<Home>().0)?
    };
}

#[tauri::command]
pub async fn browser_open<R: Runtime>(app: AppHandle<R>, webview: Webview<R>, body: Value) -> Done {
    guarded!(webview, app);
    go(&app, &app.state::<Tabs>(), &body, Who::Person, true, false)
}

/// Q's navigation is put to the judge with what the page knows: whether the host was granted, whether Q is tainted.
#[tauri::command]
pub async fn browser_navigate<R: Runtime>(app: AppHandle<R>, webview: Webview<R>, body: Value) -> Done {
    guarded!(webview, app);
    let who = who_of(body.get("who").and_then(Value::as_str));
    let granted = body.get("granted").and_then(Value::as_bool).unwrap_or(true);
    let tainted = body.get("tainted").and_then(Value::as_bool).unwrap_or(false);
    go(&app, &app.state::<Tabs>(), &body, who, granted, tainted)
}

#[tauri::command]
pub async fn browser_show<R: Runtime>(app: AppHandle<R>, webview: Webview<R>, body: Value) -> Done {
    guarded!(webview, app);
    let tabs = app.state::<Tabs>();
    let id = id_of(&body)?;
    let shown = tab(&app, &tabs, &id)?;
    let b = body.get("bounds").cloned().unwrap_or(Value::Null);
    let n = |k: &str| b.get(k).and_then(Value::as_f64).unwrap_or(0.0).round();
    for (other, label) in tabs.labels.lock().unwrap().iter() {
        if *other != id {
            if let Some(v) = app.get_webview(label) {
                let _ = v.hide();
            }
        }
    }
    let _ = shown.set_position(LogicalPosition::new(n("x"), n("y")));
    let _ = shown.set_size(LogicalSize::new(n("width").max(1.0), n("height").max(1.0)));
    shown.show().map_err(|e| fail("browser.tab", e.to_string()))?;
    Ok(Value::Bool(true))
}

#[tauri::command]
pub async fn browser_hide<R: Runtime>(app: AppHandle<R>, webview: Webview<R>, body: Value) -> Done {
    guarded!(webview, app);
    let tabs = app.state::<Tabs>();
    let only = id_of(&body).ok();
    for (id, label) in tabs.labels.lock().unwrap().iter() {
        if only.as_deref().is_none_or(|o| o == id) {
            if let Some(v) = app.get_webview(label) {
                let _ = v.hide();
            }
        }
    }
    Ok(Value::Bool(true))
}

#[tauri::command]
pub async fn browser_back<R: Runtime>(app: AppHandle<R>, webview: Webview<R>, body: Value) -> Done {
    guarded!(webview, app);
    let _ = tab(&app, &app.state::<Tabs>(), &id_of(&body)?)?.eval("history.back()");
    Ok(Value::Bool(true))
}

#[tauri::command]
pub async fn browser_forward<R: Runtime>(app: AppHandle<R>, webview: Webview<R>, body: Value) -> Done {
    guarded!(webview, app);
    let _ = tab(&app, &app.state::<Tabs>(), &id_of(&body)?)?.eval("history.forward()");
    Ok(Value::Bool(true))
}

#[tauri::command]
pub async fn browser_reload<R: Runtime>(app: AppHandle<R>, webview: Webview<R>, body: Value) -> Done {
    guarded!(webview, app);
    tab(&app, &app.state::<Tabs>(), &id_of(&body)?)?.reload().map_err(|e| fail("browser.tab", e.to_string()))?;
    Ok(Value::Bool(true))
}

#[tauri::command]
pub async fn browser_close<R: Runtime>(app: AppHandle<R>, webview: Webview<R>, body: Value) -> Done {
    guarded!(webview, app);
    let tabs = app.state::<Tabs>();
    let id = id_of(&body)?;
    if let Ok(v) = tab(&app, &tabs, &id) {
        let _ = v.close();
    }
    tabs.labels.lock().unwrap().remove(&id);
    tabs.refs.lock().unwrap().remove(&id);
    Ok(Value::Bool(true))
}

#[tauri::command]
pub async fn browser_snapshot<R: Runtime>(app: AppHandle<R>, webview: Webview<R>, body: Value) -> Done {
    guarded!(webview, app);
    let tabs = app.state::<Tabs>();
    let id = id_of(&body)?;
    let shown = tab(&app, &tabs, &id)?;
    #[cfg(windows)]
    {
        let (page, refs) = crate::cdp::snapshot(&shown).await?;
        tabs.refs.lock().unwrap().insert(id, refs);
        Ok(page)
    }
    #[cfg(not(windows))]
    {
        let _ = id;
        agent(&shown, json!({ "op": "snapshot" })).await
    }
}

#[tauri::command]
pub async fn browser_act<R: Runtime>(app: AppHandle<R>, webview: Webview<R>, body: Value) -> Done {
    guarded!(webview, app);
    let tabs = app.state::<Tabs>();
    let id = id_of(&body)?;
    let shown = tab(&app, &tabs, &id)?;
    #[cfg(windows)]
    {
        let refs = tabs.refs.lock().unwrap().get(&id).cloned().unwrap_or_default();
        let text = |k: &str| body.get(k).and_then(Value::as_str).unwrap_or_default().to_string();
        // A refusal is the page's to read as `{ ok: false, code, message }`, as the page agent answers it.
        Ok(crate::cdp::act(&shown, &refs, &text("ref"), &text("act"), &text("value")).await.unwrap_or_else(|f| json!({ "ok": false, "code": f.code, "message": f.message })))
    }
    #[cfg(not(windows))]
    {
        let _ = id;
        agent(&shown, json!({ "op": "act", "ref": body.get("ref"), "act": body.get("act"), "value": body.get("value") })).await
    }
}

/// The most a tab's data may be once read (browser_data.js keeps within 1 MiB of JSON-LD plus its bounded tags).
const DATA_LIMIT: usize = 2 * 1024 * 1024;

/// JSON with every object's keys in order and no spaces: the bytes a κ of a value is taken over.
pub fn canonical(value: &Value) -> String {
    match value {
        Value::Object(map) => {
            let mut keys: Vec<&String> = map.keys().collect();
            keys.sort();
            let fields: Vec<String> = keys.iter().map(|k| format!("{}:{}", Value::String((*k).clone()), canonical(&map[*k]))).collect();
            format!("{{{}}}", fields.join(","))
        }
        Value::Array(items) => format!("[{}]", items.iter().map(canonical).collect::<Vec<_>>().join(",")),
        other => other.to_string(),
    }
}

/// What browser_data returns for a tab at `url` whose page gave `data`: the data marked as untrusted text read from a
/// rendered page, with its κ (BLAKE3 over `canonical(data)`), so a caller binds exactly what it was given.
pub fn data_answer(url: &str, data: Value) -> Done {
    let Value::Object(_) = data else { return Err(fail("hands.error", "the page's data is not an object")) };
    let bytes = canonical(&data);
    if bytes.len() > DATA_LIMIT {
        return Err(fail("browser.data", format!("the page's data is {} bytes, over {DATA_LIMIT}", bytes.len())));
    }
    Ok(json!({
        "untrusted": true,
        "evidence": "read from a rendered page",
        "url": url,
        "kappa": format!("blake3:{}", blake3::hash(bytes.as_bytes()).to_hex()),
        "data": data,
    }))
}

/// A tab's own structured data, read-only: its JSON-LD blocks, feed links and preview tags (browser_data.js). The
/// address is the engine's, not the page's word. No script of the page is called; on Windows the reader runs in an
/// isolated world. The answer is text from an untrusted page, and says so.
#[tauri::command]
pub async fn browser_data<R: Runtime>(app: AppHandle<R>, webview: Webview<R>, body: Value) -> Done {
    guarded!(webview, app);
    let tabs = app.state::<Tabs>();
    let id = id_of(&body)?;
    let shown = tab(&app, &tabs, &id)?;
    let url = shown.url().map(|u| u.to_string()).unwrap_or_default();
    #[cfg(windows)]
    let data = crate::cdp::read_data(&shown).await?;
    #[cfg(not(windows))]
    let data = evaluate(&shown, DATA.to_string()).await?;
    data_answer(&url, data)
}

/// The bridge Hologram's page calls, the same calls as Electron's (desktop/preload.cjs), defined only on Hologram's
/// own origin. `__HOME__` is that origin.
const BRIDGE: &str = r#"(() => {
  if (location.origin !== __HOME__ || window.top !== window || !window.__TAURI_INTERNALS__) return;
  const tauri = window.__TAURI_INTERNALS__;
  const ask = (name) => (body) => tauri.invoke(`browser_${name}`, { body: body ?? {} }).catch((error) => {
    throw Object.assign(new Error(error?.message ?? String(error)), { code: error?.code ?? "browser.error" });
  });
  const heard = new Set();
  Object.defineProperty(window, "__hologramBrowserHeard", { value: (body) => { for (const f of heard) { try { f(body); } catch {} } } });
  Object.defineProperty(window, "hologramBrowser", { value: Object.freeze({
    open: ask("open"), navigate: ask("navigate"), show: ask("show"), hide: ask("hide"),
    back: ask("back"), forward: ask("forward"), reload: ask("reload"), close: ask("close"),
    snapshot: ask("snapshot"), act: ask("act"), data: ask("data"),
    onEvent: (listener) => { heard.add(listener); return () => heard.delete(listener); },
  }) });
})()"#;

/// The bridge for this home's origin.
pub fn bridge(home: &Url) -> String {
    BRIDGE.replace("__HOME__", &origin_literal(home))
}

/// Hologram's origin as a JavaScript string literal, for a bridge's `__HOME__`.
pub(crate) fn origin_literal(home: &Url) -> String {
    let origin = format!("{}://{}{}", home.scheme(), home.host_str().unwrap_or(""), home.port().map(|p| format!(":{p}")).unwrap_or_default());
    serde_json::to_string(&origin).unwrap()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_tab_s_data_is_marked_untrusted_with_the_k_of_its_canonical_bytes() {
        let data = json!({ "title": "A", "og": { "og:title": ["A"] }, "jsonld": [], "feeds": [], "truncated": false });
        assert_eq!(canonical(&data), r#"{"feeds":[],"jsonld":[],"og":{"og:title":["A"]},"title":"A","truncated":false}"#);
        let answer = data_answer("https://example.org/", data.clone()).unwrap();
        assert_eq!(answer["untrusted"], json!(true));
        assert_eq!(answer["evidence"], json!("read from a rendered page"));
        assert_eq!(answer["url"], json!("https://example.org/"));
        assert_eq!(answer["kappa"], json!(format!("blake3:{}", blake3::hash(canonical(&data).as_bytes()).to_hex())));
        assert_eq!(answer["data"], data);
        // The same data with its keys in another order has the same κ.
        let reordered: Value = serde_json::from_str(r#"{"truncated":false,"feeds":[],"title":"A","jsonld":[],"og":{"og:title":["A"]}}"#).unwrap();
        assert_eq!(data_answer("https://example.org/", reordered).unwrap()["kappa"], answer["kappa"]);
    }

    #[test]
    fn a_tab_s_data_over_the_bound_or_not_an_object_is_refused() {
        let big = json!({ "jsonld": ["x".repeat(DATA_LIMIT)] });
        assert_eq!(data_answer("https://example.org/", big).unwrap_err().code, "browser.data");
        assert_eq!(data_answer("https://example.org/", json!("text")).unwrap_err().code, "hands.error");
    }

    fn url(s: &str) -> Url {
        s.parse().unwrap()
    }

    #[test]
    fn only_the_web_s_pages_load_and_q_only_where_the_person_granted() {
        let web = url("https://example.org/");
        assert_eq!(judge(&web, Who::Person, true, false, Kind::Navigate), Answer::Allow);
        assert_eq!(judge(&web, Who::Page, false, true, Kind::Navigate), Answer::Allow);
        assert_eq!(judge(&web, Who::Q, false, false, Kind::Navigate), Answer::Refuse);
        assert_eq!(judge(&web, Who::Q, true, true, Kind::Navigate), Answer::Ask);
        assert_eq!(judge(&web, Who::Q, true, false, Kind::Navigate), Answer::Allow);
        for other in ["file:///C:/Windows/", "javascript:alert(1)", "hologram://localhost/agents.html", "data:text/html,x"] {
            assert_eq!(judge(&url(other), Who::Person, true, false, Kind::Navigate), Answer::Refuse, "{other}");
        }
        assert_eq!(judge(&web, Who::Page, true, false, Kind::Popup), Answer::Tab);
        assert_eq!(judge(&web, Who::Page, true, false, Kind::Permission), Answer::Refuse);
    }

    /// Every request the model can be asked, against the answer its definitions give: the crate is held to the model on
    /// all 72 (two schemes, three askers, two hosts, two taints, three kinds).
    #[test]
    fn the_certified_judge_answers_every_request_as_the_model_does() {
        let mut n = 0;
        for scheme in Scheme::ALL {
            for who in Who::ALL {
                for host in Host::ALL {
                    for taint in Taint::ALL {
                        for kind in Kind::ALL {
                            let want = match (scheme, kind, who, host, taint) {
                                (Scheme::Other, ..) => Answer::Refuse,
                                (_, Kind::Popup, ..) => Answer::Tab,
                                (_, Kind::Permission, ..) => Answer::Refuse,
                                (_, _, Who::Q, Host::Other, _) => Answer::Refuse,
                                (_, _, Who::Q, Host::Granted, Taint::Tainted) => Answer::Ask,
                                _ => Answer::Allow,
                            };
                            assert_eq!(browser_judge(BrowserRequest { scheme, who, host, taint, kind }), want, "{scheme:?} {who:?} {host:?} {taint:?} {kind:?}");
                            n += 1;
                        }
                    }
                }
            }
        }
        assert_eq!(n, 72);
    }

    #[test]
    fn the_bridge_is_hologram_s_origin_s_only() {
        assert!(bridge(&url("http://hologram.localhost/agents.html")).contains(r#"location.origin !== "http://hologram.localhost""#));
        assert!(bridge(&url("hologram://localhost/agents.html")).contains(r#"location.origin !== "hologram://localhost""#));
        assert!(bridge(&url("http://localhost:4173/agents.html")).contains(r#""http://localhost:4173""#));
    }
}
