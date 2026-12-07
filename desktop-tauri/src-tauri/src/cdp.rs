// Q's hands on Windows: WebView2's own DevTools protocol (CDP), what Electron's hands use through webContents.debugger
// (desktop/browser-views.cjs) and Playwright drives Chromium with. The page is read from the engine's accessibility tree,
// as Playwright's ARIA snapshot (`- role "name" [ref=eN]`), and acted on with real mouse and key input at an element's
// place, so a page sees trusted events. This is a port of browser-views.cjs's `snapshot` and `act`, line for line where
// it can be; the two answer in the same form.
//
// macOS and Linux have no such protocol in their system webview: there the page agent (browser_agent.js) is the hands.
use crate::browser::{fail, Failure};
use serde_json::{json, Value};
use std::collections::{HashMap, HashSet};
use std::sync::mpsc;
use std::time::Duration;
use tauri::{Runtime, Webview};
use webview2_com::CallDevToolsProtocolMethodCompletedHandler;
use windows_core::PCWSTR;

/// One CDP call on a tab's webview, answered as JSON.
pub async fn call<R: Runtime>(webview: &Webview<R>, method: &str, params: Value) -> Result<Value, Failure> {
    let (sent, said) = mpsc::sync_channel::<Result<String, String>>(1);
    let (method, params) = (method.to_string(), params.to_string());
    let name = method.clone();
    webview
        .with_webview(move |platform| {
            let refused = sent.clone();
            let run = || -> windows_core::Result<()> {
                // SAFETY: WebView2's COM interfaces, called on the webview's own thread (with_webview runs there).
                unsafe {
                    let core = platform.controller().CoreWebView2()?;
                    let handler = CallDevToolsProtocolMethodCompletedHandler::create(Box::new(move |status, answer| {
                        let _ = sent.try_send(status.map(|_| answer).map_err(|e| e.message()));
                        Ok(())
                    }));
                    let wide = |s: &str| s.encode_utf16().chain(Some(0)).collect::<Vec<u16>>();
                    let (method, params) = (wide(&method), wide(&params));
                    core.CallDevToolsProtocolMethod(PCWSTR(method.as_ptr()), PCWSTR(params.as_ptr()), &handler)
                }
            };
            if let Err(e) = run() {
                let _ = refused.try_send(Err(e.message()));
            }
        })
        .map_err(|e| fail("hands.error", e.to_string()))?;
    let answer = tauri::async_runtime::spawn_blocking(move || said.recv_timeout(Duration::from_secs(15)))
        .await
        .map_err(|e| fail("hands.error", e.to_string()))?
        .map_err(|_| fail("hands.timeout", format!("{name}: the engine did not answer")))?
        .map_err(|e| fail("hands.error", format!("{name}: {e}")))?;
    serde_json::from_str(&answer).map_err(|e| fail("hands.error", e.to_string()))
}

const SKIP: &[&str] = &["none", "presentation", "generic", "InlineTextBox", "LineBreak", "StaticText", "RootWebArea", "ignored"];
const ACTABLE: &[&str] = &["link", "button", "textbox", "searchbox", "combobox", "checkbox", "radio", "tab", "menuitem", "option", "switch", "slider"];

fn text_of(v: Option<&Value>) -> String {
    match v {
        Some(Value::String(s)) => s.clone(),
        Some(Value::Null) | None => String::new(),
        Some(other) => other.to_string(),
    }
}

/// The page as Playwright's ARIA snapshot, with each element Q may act on given a ref, kept in `refs`.
pub async fn snapshot<R: Runtime>(webview: &Webview<R>) -> Result<(Value, HashMap<String, i64>), Failure> {
    let mut refs = HashMap::new();
    let tree = call(webview, "Accessibility.getFullAXTree", json!({})).await?;
    let nodes = tree.get("nodes").and_then(Value::as_array).cloned().unwrap_or_default();
    let role = |n: &Value| n.pointer("/role/value").and_then(Value::as_str).unwrap_or("").to_string();
    let id = |n: &Value| text_of(n.get("nodeId"));
    let by_id: HashMap<String, &Value> = nodes.iter().map(|n| (id(n), n)).collect();
    let kept: HashSet<String> = nodes
        .iter()
        .filter(|n| {
            let r = role(n);
            !n.get("ignored").and_then(Value::as_bool).unwrap_or(false)
                && !SKIP.contains(&r.as_str())
                && (!text_of(n.pointer("/name/value")).is_empty() || ACTABLE.contains(&r.as_str()) || r == "heading")
        })
        .map(id)
        .collect();
    let depth_of = |n: &Value| {
        let mut d = 0;
        let mut p = n.get("parentId").map(|v| text_of(Some(v))).and_then(|pid| by_id.get(&pid).copied());
        while let Some(parent) = p {
            if kept.contains(&id(parent)) {
                d += 1;
            }
            p = parent.get("parentId").map(|v| text_of(Some(v))).and_then(|pid| by_id.get(&pid).copied());
        }
        d
    };
    let mut lines: Vec<String> = Vec::new();
    let mut k = 0;
    for n in &nodes {
        if !kept.contains(&id(n)) || lines.len() >= 1200 {
            continue;
        }
        let r = role(n);
        let name: String = text_of(n.pointer("/name/value")).split_whitespace().collect::<Vec<_>>().join(" ").chars().take(200).collect();
        let props: HashMap<String, Value> = n
            .get("properties")
            .and_then(Value::as_array)
            .map(|ps| ps.iter().filter_map(|p| Some((p.get("name")?.as_str()?.to_string(), p.pointer("/value/value").cloned().unwrap_or(Value::Null)))).collect())
            .unwrap_or_default();
        let mut attrs = Vec::new();
        if let Some(level) = props.get("level").filter(|v| !v.is_null()) {
            attrs.push(format!("[level={}]", text_of(Some(level))));
        }
        if let Some(checked) = props.get("checked").filter(|_| matches!(r.as_str(), "checkbox" | "radio" | "switch")) {
            attrs.push(format!("[checked={}]", text_of(Some(checked))));
        }
        if let Some(url) = props.get("url").filter(|_| r == "link") {
            attrs.push(format!("[url={}]", text_of(Some(url))));
        }
        let mut reference = String::new();
        if let Some(backend) = n.get("backendDOMNodeId").and_then(Value::as_i64).filter(|_| ACTABLE.contains(&r.as_str())) {
            k += 1;
            reference = format!(" [ref=e{k}]");
            refs.insert(format!("e{k}"), backend);
        }
        let held = text_of(n.pointer("/value/value"));
        let secret = props.get("protected").and_then(Value::as_bool).unwrap_or(false);
        let value = if matches!(r.as_str(), "textbox" | "searchbox" | "combobox") && !held.is_empty() && !secret {
            format!(": {}", serde_json::to_string(&held.chars().take(200).collect::<String>()).unwrap())
        } else {
            String::new()
        };
        let named = if name.is_empty() { String::new() } else { format!(" {}", serde_json::to_string(&name).unwrap()) };
        let attrs = if attrs.is_empty() { String::new() } else { format!(" {}", attrs.join(" ")) };
        lines.push(format!("{}- {r}{named}{attrs}{reference}{value}", "  ".repeat(depth_of(n).min(12))));
    }
    let url = webview.url().map(|u| u.to_string()).unwrap_or_default();
    let title = call(webview, "Runtime.evaluate", json!({ "expression": "document.title", "returnByValue": true })).await.ok().and_then(|v| v.pointer("/result/value").cloned()).unwrap_or(Value::String(String::new()));
    Ok((json!({ "url": url, "title": title, "yaml": lines.join("\n") }), refs))
}

async fn center_of<R: Runtime>(webview: &Webview<R>, refs: &HashMap<String, i64>, reference: &str) -> Result<(f64, f64, i64), Failure> {
    let backend = *refs.get(reference).ok_or_else(|| fail("snapshot.ref", format!("no element {reference} on this page now")))?;
    let _ = call(webview, "DOM.scrollIntoViewIfNeeded", json!({ "backendNodeId": backend })).await;
    let model = call(webview, "DOM.getBoxModel", json!({ "backendNodeId": backend })).await?;
    let q: Vec<f64> = model.pointer("/model/content").and_then(Value::as_array).map(|a| a.iter().filter_map(Value::as_f64).collect()).unwrap_or_default();
    if q.len() < 8 {
        return Err(fail("snapshot.ref", format!("{reference} has no place on the page")));
    }
    Ok(((q[0] + q[2] + q[4] + q[6]) / 4.0, (q[1] + q[3] + q[5] + q[7]) / 4.0, backend))
}

/// Clicks or types at one ref, with real input.
pub async fn act<R: Runtime>(webview: &Webview<R>, refs: &HashMap<String, i64>, reference: &str, verb: &str, value: &str) -> Result<Value, Failure> {
    match verb {
        "click" => {
            let (x, y, _) = center_of(webview, refs, reference).await?;
            for kind in ["mouseMoved", "mousePressed", "mouseReleased"] {
                call(webview, "Input.dispatchMouseEvent", json!({ "type": kind, "x": x, "y": y, "button": "left", "clickCount": if kind == "mouseMoved" { 0 } else { 1 } })).await?;
            }
            Ok(json!({ "ok": true }))
        }
        "type" => {
            let (_, _, backend) = center_of(webview, refs, reference).await?;
            let node = call(webview, "DOM.describeNode", json!({ "backendNodeId": backend })).await?;
            let attributes: Vec<String> = node.pointer("/node/attributes").and_then(Value::as_array).map(|a| a.iter().map(|v| text_of(Some(v))).collect()).unwrap_or_default();
            if attributes.chunks(2).any(|pair| pair.len() == 2 && pair[0] == "type" && pair[1] == "password") {
                return Err(fail("snapshot.secret", "a password field is never typed into"));
            }
            call(webview, "DOM.focus", json!({ "backendNodeId": backend })).await?;
            // Whatever the field held is replaced, as Playwright's fill does.
            for kind in ["keyDown", "keyUp"] {
                call(webview, "Input.dispatchKeyEvent", json!({ "type": kind, "key": "a", "code": "KeyA", "modifiers": 2 })).await?;
            }
            let send = value.ends_with('\n');
            let text = if send { &value[..value.len() - 1] } else { value };
            call(webview, "Input.insertText", json!({ "text": text })).await?;
            if send {
                call(webview, "Input.dispatchKeyEvent", json!({ "type": "keyDown", "key": "Enter", "code": "Enter", "windowsVirtualKeyCode": 13, "text": "\r" })).await?;
                call(webview, "Input.dispatchKeyEvent", json!({ "type": "keyUp", "key": "Enter", "code": "Enter", "windowsVirtualKeyCode": 13 })).await?;
            }
            Ok(json!({ "ok": true }))
        }
        other => Err(fail("snapshot.act", format!("no verb {other}"))),
    }
}

/// A tab's structured data (browser_data), read by browser_data.js in an isolated world of the tab's main frame: the
/// page's own script shares the DOM but not this world's globals, so it cannot change what the reader's calls return.
pub async fn read_data<R: Runtime>(webview: &Webview<R>) -> Result<Value, Failure> {
    let tree = call(webview, "Page.getFrameTree", json!({})).await?;
    let frame = tree.pointer("/frameTree/frame/id").and_then(Value::as_str).ok_or_else(|| fail("hands.error", "no main frame"))?.to_string();
    let world = call(webview, "Page.createIsolatedWorld", json!({ "frameId": frame, "worldName": "hologram-data", "grantUniveralAccess": false })).await?;
    let context = world.get("executionContextId").and_then(Value::as_i64).ok_or_else(|| fail("hands.error", "no isolated world"))?;
    let read = call(webview, "Runtime.evaluate", json!({ "expression": crate::browser::DATA, "contextId": context, "returnByValue": true })).await?;
    if let Some(thrown) = read.get("exceptionDetails") {
        return Err(fail("hands.error", format!("the reader failed: {}", thrown.pointer("/exception/description").and_then(Value::as_str).unwrap_or("an exception"))));
    }
    let text = read.pointer("/result/value").and_then(Value::as_str).ok_or_else(|| fail("hands.error", "the reader gave no text"))?;
    serde_json::from_str(text).map_err(|e| fail("hands.error", e.to_string()))
}
