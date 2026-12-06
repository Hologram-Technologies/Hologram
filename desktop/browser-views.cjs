// Hologram's Browser in its Electron app: real Chromium, one view per Browser tab, inside Hologram's window.
//
// The Hologram page (agents-aside.mjs) owns the tabs and the address bar; it tells this file where each tab's page is
// on screen (`show` with its bounds), and this file draws a WebContentsView there: Chrome's own rendering at the
// screen's pixel density, with nothing between the site and the person. Each view is sandboxed, in a partition of
// its own (`persist:hologram-web`, kept apart from Hologram's own storage), and closed with its tab.
//
// What a view may do is decided by the judge of ui/app/src/BrowserViews.lex.tex, whose guarantees Lean's kernel
// proves (BrowserViewsProofs): no page but http(s) ever loads, no device permission is ever given to a page, a popup
// is a Hologram tab or nothing, and Q never goes to a host the person did not grant. `judge` below is that judge;
// test/browser-views.test.mjs reads it from the model and holds this one equal to it in every case.
//
// Q's hands are Chromium's own debugging protocol (webContents.debugger, CDP), what Playwright drives a browser with:
// the accessibility tree as Playwright's ARIA snapshot (`- role "name" [ref=eN]`), and real mouse and key input at an
// element's place. The page names each snapshot by its κ-label and refuses an act on one the page has moved on from
// (QHands.lex.tex); this file answers only what it is asked.
"use strict";

const SCHEME = { web: 0, other: 1 };
const WHO = { person: 0, q: 1, page: 2 };
const KIND = { navigate: 0, popup: 1, permission: 2 };
const ANSWER = ["allow", "ask", "refuse", "tab"];

/** The judge (BrowserViews.lex.tex viewsJudge): the rules in order, the first that holds answers. */
function judge({ scheme, who, host, tainted, kind }) {
  if (scheme === SCHEME.other) return "refuse";                 // viewsRule1
  if (kind === KIND.permission) return "refuse";                // viewsRule2
  if (kind === KIND.popup) return "tab";                        // viewsRule3
  if (who === WHO.q && host === 1) return "refuse";             // viewsRule4
  if (who === WHO.q && tainted === 1) return "ask";             // viewsRule5
  return "allow";
}
const schemeOf = (url) => { try { return /^https?:$/.test(new URL(url).protocol) ? SCHEME.web : SCHEME.other; } catch { return SCHEME.other; } };

/**
 * Attaches the Browser to Hologram's window: `win` the BrowserWindow, `ipcMain` Electron's. `hologramOrigin(url)`
 * says whether a sender is Hologram's own page (only it may drive the views). Gives { views, close }.
 */
function attachBrowser({ win, ipcMain, WebContentsView = require("electron").WebContentsView, session = require("electron").session, hologramOrigin = () => true, partition = "persist:hologram-web" }) {
  const views = new Map(); // tab id -> { view, refs: Map(ref -> backendNodeId) }
  const web = session.fromPartition(partition);
  // Device permissions (camera, microphone, location, notifications…): a page asks, the judge refuses. Always.
  web.setPermissionRequestHandler((_wc, _permission, done) => done(judge({ scheme: SCHEME.web, who: WHO.page, host: 0, tainted: 0, kind: KIND.permission }) === "allow"));
  web.setPermissionCheckHandler(() => false);
  const tell = (body) => { if (!win.isDestroyed()) win.webContents.send("browser:event", body); };

  function make(id) {
    const view = new WebContentsView({ webPreferences: { partition, sandbox: true, contextIsolation: true, nodeIntegration: false, webSecurity: true, spellcheck: false } });
    const wc = view.webContents;
    const entry = { view, refs: new Map(), id };
    views.set(id, entry);
    win.contentView.addChildView(view);
    view.setVisible(false);
    // A page going somewhere by itself (a link in it, a redirect) is the page's navigation: the judge decides it.
    wc.on("will-navigate", (event, url) => { if (judge({ scheme: schemeOf(url), who: WHO.page, host: 0, tainted: 0, kind: KIND.navigate }) !== "allow") event.preventDefault(); });
    wc.on("will-redirect", (event, url) => { if (schemeOf(url) !== SCHEME.web) event.preventDefault(); });
    // A popup is never a free window: it becomes a Hologram tab (the page opens it), or nothing.
    wc.setWindowOpenHandler(({ url }) => { if (judge({ scheme: schemeOf(url), who: WHO.page, host: 0, tainted: 0, kind: KIND.popup }) === "tab") tell({ id, type: "popup", url }); return { action: "deny" }; });
    const page = (extra = {}) => tell({ id, type: "page", url: wc.getURL(), title: wc.getTitle(), loading: wc.isLoading(), back: wc.navigationHistory.canGoBack(), forward: wc.navigationHistory.canGoForward(), ...extra });
    let started = 0;
    wc.on("did-start-loading", () => { started = Date.now(); page(); });
    wc.on("did-stop-loading", () => page({ ms: started ? Date.now() - started : null }));
    wc.on("did-navigate", () => { entry.refs.clear(); page(); });
    wc.on("did-navigate-in-page", () => page());
    wc.on("page-title-updated", () => page());
    wc.on("did-fail-load", (_e, code, description, url, main) => { if (main && code !== -3) tell({ id, type: "failed", url, code, description }); });
    return entry;
  }
  const get = (id) => views.get(id) ?? (() => { throw Object.assign(new Error(`no Browser tab ${id}`), { code: "browser.tab" }); })();
  async function go(id, url, who = WHO.person, host = 0, tainted = 0) {
    const said = judge({ scheme: schemeOf(url), who, host, tainted, kind: KIND.navigate });
    if (said !== "allow") throw Object.assign(new Error(`${url}: ${said === "ask" ? "the person's yes is needed" : "not opened"}`), { code: `browser.${said}` });
    const entry = views.get(id) ?? make(id);
    await entry.view.webContents.loadURL(url).catch((error) => { if (!/ERR_ABORTED/.test(String(error))) throw error; });
    return { url: entry.view.webContents.getURL() };
  }

  // ---- Q's hands: CDP over webContents.debugger -------------------------------------------------------------------
  async function cdp(entry, method, params = {}) {
    const dbg = entry.view.webContents.debugger;
    if (!dbg.isAttached()) dbg.attach("1.3");
    return dbg.sendCommand(method, params);
  }
  const SKIP = new Set(["none", "presentation", "generic", "InlineTextBox", "LineBreak", "StaticText", "RootWebArea", "ignored"]);
  const ACTABLE = new Set(["link", "button", "textbox", "searchbox", "combobox", "checkbox", "radio", "tab", "menuitem", "option", "switch", "slider"]);
  async function snapshot(id) {
    const entry = get(id);
    const { nodes } = await cdp(entry, "Accessibility.getFullAXTree");
    const byId = new Map(nodes.map((n) => [n.nodeId, n]));
    const kept = new Set(nodes.filter((n) => !n.ignored && !SKIP.has(n.role?.value) && (n.name?.value || ACTABLE.has(n.role?.value) || n.role?.value === "heading")).map((n) => n.nodeId));
    const depthOf = (n) => { let d = 0; for (let p = byId.get(n.parentId); p; p = byId.get(p.parentId)) if (kept.has(p.nodeId)) d += 1; return d; };
    entry.refs.clear();
    const lines = [];
    let k = 0;
    for (const n of nodes) {
      if (!kept.has(n.nodeId) || lines.length >= 1200) continue;
      const role = n.role.value;
      const name = String(n.name?.value ?? "").replace(/\s+/g, " ").trim().slice(0, 200);
      const props = Object.fromEntries((n.properties ?? []).map((p) => [p.name, p.value?.value]));
      const attrs = [];
      if (props.level) attrs.push(`[level=${props.level}]`);
      if (props.checked !== undefined && (role === "checkbox" || role === "radio" || role === "switch")) attrs.push(`[checked=${props.checked}]`);
      if (props.url && role === "link") attrs.push(`[url=${props.url}]`);
      let ref = "";
      if (n.backendDOMNodeId && ACTABLE.has(role)) { k += 1; ref = ` [ref=e${k}]`; entry.refs.set(`e${k}`, n.backendDOMNodeId); }
      const value = (role === "textbox" || role === "searchbox" || role === "combobox") && n.value?.value && !props.protected ? `: ${JSON.stringify(String(n.value.value).slice(0, 200))}` : "";
      lines.push(`${"  ".repeat(Math.min(depthOf(n), 12))}- ${role}${name ? ` ${JSON.stringify(name)}` : ""}${attrs.length ? ` ${attrs.join(" ")}` : ""}${ref}${value}`);
    }
    const wc = entry.view.webContents;
    return { url: wc.getURL(), title: wc.getTitle(), yaml: lines.join("\n") };
  }
  async function centerOf(entry, ref) {
    const backendNodeId = entry.refs.get(ref);
    if (!backendNodeId) throw Object.assign(new Error(`no element ${ref} on this page now`), { code: "snapshot.ref" });
    await cdp(entry, "DOM.scrollIntoViewIfNeeded", { backendNodeId }).catch(() => {});
    const { model } = await cdp(entry, "DOM.getBoxModel", { backendNodeId });
    const q = model.content;
    return { x: (q[0] + q[2] + q[4] + q[6]) / 4, y: (q[1] + q[3] + q[5] + q[7]) / 4, backendNodeId };
  }
  async function act(id, { ref, act: verb, value }) {
    const entry = get(id);
    if (verb === "click") {
      const { x, y } = await centerOf(entry, ref);
      for (const type of ["mouseMoved", "mousePressed", "mouseReleased"]) await cdp(entry, "Input.dispatchMouseEvent", { type, x, y, button: "left", clickCount: type === "mouseMoved" ? 0 : 1 });
      return { ok: true };
    }
    if (verb === "type") {
      const { backendNodeId } = await centerOf(entry, ref);
      const { node } = await cdp(entry, "DOM.describeNode", { backendNodeId });
      if ((node.attributes ?? []).some((a, i, all) => i % 2 === 0 && a === "type" && all[i + 1] === "password")) throw Object.assign(new Error("a password field is never typed into"), { code: "snapshot.secret" });
      await cdp(entry, "DOM.focus", { backendNodeId });
      // Whatever the field held is replaced, as Playwright's fill does.
      await cdp(entry, "Input.dispatchKeyEvent", { type: "keyDown", key: "a", code: "KeyA", modifiers: process.platform === "darwin" ? 4 : 2 });
      await cdp(entry, "Input.dispatchKeyEvent", { type: "keyUp", key: "a", code: "KeyA", modifiers: process.platform === "darwin" ? 4 : 2 });
      const text = String(value ?? "");
      const send = text.endsWith("\n");
      await cdp(entry, "Input.insertText", { text: send ? text.slice(0, -1) : text });
      if (send) for (const type of ["keyDown", "keyUp"]) await cdp(entry, "Input.dispatchKeyEvent", { type, key: "Enter", code: "Enter", windowsVirtualKeyCode: 13, text: type === "keyDown" ? "\r" : undefined });
      return { ok: true };
    }
    throw Object.assign(new Error(`no verb ${verb}`), { code: "snapshot.act" });
  }

  // ---- what Hologram's page asks -----------------------------------------------------------------------------------
  const handlers = {
    open: ({ id, url }) => go(id, url, WHO.person),
    // Q's navigation is put to the judge with what the page knows: whether the host was granted, whether Q is tainted.
    navigate: ({ id, url, who = "person", granted = true, tainted = false }) => go(id, url, WHO[who] ?? WHO.person, granted ? 0 : 1, tainted ? 1 : 0),
    show: ({ id, bounds }) => { const e = get(id); for (const [other, v] of views) v.view.setVisible(other === id); e.view.setBounds({ x: Math.round(bounds.x), y: Math.round(bounds.y), width: Math.max(1, Math.round(bounds.width)), height: Math.max(1, Math.round(bounds.height)) }); e.view.setVisible(true); return true; },
    hide: ({ id }) => { if (id == null) for (const v of views.values()) v.view.setVisible(false); else views.get(id)?.view.setVisible(false); return true; },
    back: ({ id }) => { const h = get(id).view.webContents.navigationHistory; if (h.canGoBack()) h.goBack(); return true; },
    forward: ({ id }) => { const h = get(id).view.webContents.navigationHistory; if (h.canGoForward()) h.goForward(); return true; },
    reload: ({ id }) => { get(id).view.webContents.reload(); return true; },
    close: ({ id }) => { const e = views.get(id); if (e) { win.contentView.removeChildView(e.view); e.view.webContents.close(); views.delete(id); } return true; },
    snapshot: ({ id }) => snapshot(id),
    act: ({ id, ref, act: verb, value }) => act(id, { ref, act: verb, value }),
  };
  for (const [name, f] of Object.entries(handlers)) {
    ipcMain.handle(`browser:${name}`, async (event, body) => {
      if (event.sender !== win.webContents || !hologramOrigin(event.senderFrame?.url ?? "")) throw Object.assign(new Error("only Hologram's own page drives its Browser"), { code: "browser.sender" });
      return f(body ?? {});
    });
  }
  win.on("closed", () => views.clear());
  return { views, close: (id) => handlers.close({ id }) };
}

module.exports = { attachBrowser, judge, SCHEME, WHO, KIND, ANSWER };
