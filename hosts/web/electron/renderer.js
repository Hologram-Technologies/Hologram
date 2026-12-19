// The renderer side of one BrowserWindow (electron/host.mjs): ipcRenderer, contextBridge and the preload's require, over
// the one MessagePort the host gives the window. Whatever goes through that port is asked of decide.mjs on the host's
// side; this script decides nothing.
//
// A window is one of two kinds, and this one script serves both:
//   - on a preview origin of its own (the app's files served by κ through preview-host.mjs): the host puts this script
//     and the preload (/__electron/renderer.js, /__electron/preload.js, from the app's own origin, so the app's own
//     policy admits them) first in the page's head, and the page loads as it would in Electron;
//   - in a sandboxed frame (window.html, while no preview zone is named): the frame's loader hands over the port, runs
//     this script from a blob: URL, and the host sends the page, which is written here from blob: URLs.
// Preload and page share one world, so contextBridge gives the page the preload's object itself: the isolation that
// holds is the window's origin.
(() => {
  "use strict";
  const WINDOW = Symbol.for("holospace.window");
  const PRELOAD = Symbol.for("holospace.preload");
  let port = null;
  let given = null; // what the host said of this window: versions, refusals, unsupported
  const waiting = [];
  const post = (message) => { if (port) port.postMessage(message); else waiting.push(message); };
  let nextInvoke = 0;
  const invokes = new Map();
  const listeners = new Map();
  const refused = (refusal, what) => Object.assign(new Error(`${what}: refused (${refusal}): ${given?.refusals?.[refusal] ?? "refused"}`), { code: "ERR_HOLOSPACE_REFUSED", refusal });

  const ipcRenderer = {
    on(channel, listener) { const list = listeners.get(channel) ?? []; list.push(listener); listeners.set(channel, list); return ipcRenderer; },
    once(channel, listener) { const once = (...args) => { ipcRenderer.removeListener(channel, once); listener(...args); }; once.listener = listener; return ipcRenderer.on(channel, once); },
    addListener(channel, listener) { return ipcRenderer.on(channel, listener); },
    removeListener(channel, listener) { const list = (listeners.get(channel) ?? []).filter((f) => f !== listener && f.listener !== listener); listeners.set(channel, list); return ipcRenderer; },
    off(channel, listener) { return ipcRenderer.removeListener(channel, listener); },
    removeAllListeners(channel) { if (channel === undefined) listeners.clear(); else listeners.delete(channel); return ipcRenderer; },
    listenerCount(channel) { return (listeners.get(channel) ?? []).length; },
    send(channel, ...args) { post({ send: { channel: String(channel), args } }); },
    invoke(channel, ...args) {
      return new Promise((resolve, reject) => { const id = (nextInvoke += 1); invokes.set(id, { resolve, reject }); post({ invoke: { id, channel: String(channel), args } }); });
    },
    sendSync(channel) {
      const refusal = given?.unsupported?.sendSync ?? "notSupported(sendSync)";
      post({ refused: { api: "sendSync", what: `ipcRenderer.sendSync('${channel}')`, refusal } });
      throw refused(refusal, "ipcRenderer.sendSync");
    },
  };
  const contextBridge = {
    exposeInMainWorld(key, api) {
      if (Object.hasOwn(window, key)) throw new Error(`Cannot bind an API on top of an existing property on the window object: ${key}`);
      Object.defineProperty(window, key, { value: Object.isFrozen(api) || typeof api !== "object" || api === null ? api : Object.freeze(api), enumerable: true });
    },
  };
  class EventEmitter {
    constructor() { this._on = new Map(); }
    on(name, fn) { (this._on.get(name) ?? this._on.set(name, []).get(name)).push(fn); return this; }
    addListener(name, fn) { return this.on(name, fn); }
    once(name, fn) { const once = (...a) => { this.off(name, once); fn(...a); }; return this.on(name, once); }
    off(name, fn) { this._on.set(name, (this._on.get(name) ?? []).filter((f) => f !== fn)); return this; }
    removeListener(name, fn) { return this.off(name, fn); }
    emit(name, ...args) { const list = [...(this._on.get(name) ?? [])]; for (const fn of list) fn.apply(this, args); return list.length > 0; }
  }
  // A sandboxed preload's require, as Electron's: electron's renderer modules and a few of Node's; nothing else.
  const preloadRequire = (name) => {
    switch (String(name).replace(/^node:/, "")) {
      case "electron": return { ipcRenderer, contextBridge };
      case "events": return Object.assign(EventEmitter, { EventEmitter });
      case "timers": return { setTimeout, clearTimeout, setInterval, clearInterval, setImmediate: (fn, ...a) => setTimeout(fn, 0, ...a), clearImmediate: clearTimeout };
      case "url": return { URL, URLSearchParams };
      default: throw new Error(`module not found: ${name}`);
    }
  };
  // The preload, as the host wraps it: run once, with what the host said of this window.
  Object.defineProperty(window, PRELOAD, {
    configurable: true,
    value: (config, body) => {
      delete window[PRELOAD];
      given = config;
      const module = { exports: {} };
      const process = { type: "renderer", platform: config.platform ?? "linux", versions: config.versions, env: {}, argv: [], contextIsolated: true, sandboxed: true, cwd: () => "/" };
      body(preloadRequire, process, module, module.exports, config.path, config.path.slice(0, config.path.lastIndexOf("/")) || "/", window);
    },
  });

  const TYPES = { ".js": "text/javascript", ".mjs": "text/javascript", ".cjs": "text/javascript", ".css": "text/css", ".html": "text/html", ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".gif": "image/gif", ".webp": "image/webp", ".ico": "image/x-icon", ".woff": "font/woff", ".woff2": "font/woff2", ".ttf": "font/ttf", ".wav": "audio/wav", ".mp3": "audio/mpeg", ".mp4": "video/mp4" };
  const typeOf = (path) => TYPES[(/\.[^./]+$/.exec(path) ?? [""])[0].toLowerCase()] ?? "application/octet-stream";

  // A sandboxed frame's page, built here with the DOM (no document.write, which Firefox did not carry past a
  // parser-blocking blob: script every time): its files as blob: URLs, which the frame's own policy admits. Its
  // scripts are made afresh and run in order, the preload first; then DOMContentLoaded and load are fired, as a page
  // that loaded fires them, for the listeners the preload and the page set.
  function render(load) {
    const files = load.files;
    const urls = new Map();
    const pathOf = (ref, from) => {
      if (!ref || ref.startsWith("#") || (/^[a-z][a-z0-9+.-]*:/i.test(ref) && !/^file:/i.test(ref))) return null;
      try { return decodeURIComponent(new URL(ref, `file://${from}`).pathname); } catch { return null; }
    };
    const blobOf = (path) => {
      if (!(path in files)) return null;
      if (!urls.has(path)) {
        let body = files[path];
        // A stylesheet's own references (fonts, images, @import) are to the app's files too.
        if (typeOf(path) === "text/css") body = new TextDecoder().decode(body).replace(/url\(\s*(['"]?)([^'")]+)\1\s*\)/g, (whole, q, ref) => { const p = pathOf(ref, path); const u = p && blobOf(p); return u ? `url(${q}${u}${q})` : whole; }).replace(/@import\s+(['"])([^'"]+)\1/g, (whole, q, ref) => { const p = pathOf(ref, path); const u = p && blobOf(p); return u ? `@import ${q}${u}${q}` : whole; });
        urls.set(path, URL.createObjectURL(new Blob([body], { type: typeOf(path) })));
      }
      return urls.get(path);
    };
    const doc = new DOMParser().parseFromString(load.html, "text/html");
    for (const meta of doc.querySelectorAll("meta[http-equiv]")) if (/^content-security-policy$/i.test(meta.getAttribute("http-equiv"))) meta.remove();
    for (const el of doc.querySelectorAll("[src], link[href]")) {
      const attr = el.hasAttribute("src") ? "src" : "href";
      const p = pathOf(el.getAttribute(attr), load.file);
      const u = p && blobOf(p);
      if (u) el.setAttribute(attr, u);
    }
    for (const script of doc.querySelectorAll("script:not([src])")) {
      script.setAttribute("src", URL.createObjectURL(new Blob([script.textContent], { type: "text/javascript" })));
      script.textContent = "";
    }
    if (load.preload) {
      const script = doc.createElement("script");
      script.setAttribute("src", URL.createObjectURL(new Blob([load.preload.wrapped], { type: "text/javascript" })));
      doc.head.prepend(script);
    }
    // A parsed script never runs: each is put in as a script made here, with the same attributes, in document order.
    const fresh = [...doc.querySelectorAll("script")].map((old) => {
      const script = document.createElement("script");
      for (const { name, value } of old.attributes) script.setAttribute(name, value);
      script.async = false;
      old.replaceWith(doc.createComment("holospace-script"));
      return script;
    });
    const root = document.importNode(doc.documentElement, true);
    document.documentElement.replaceWith(root);
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_COMMENT);
    const marks = [];
    for (let n = walker.nextNode(); n; n = walker.nextNode()) if (n.data === "holospace-script") marks.push(n);
    const ran = fresh.map((script, i) => {
      const done = new Promise((resolve) => { script.addEventListener("load", resolve, { once: true }); script.addEventListener("error", resolve, { once: true }); });
      marks[i].replaceWith(script);
      return script.type === "module" || script.hasAttribute("async") ? Promise.resolve() : done;
    });
    Promise.all(ran).then(() => {
      document.dispatchEvent(new Event("DOMContentLoaded", { bubbles: true }));
      window.dispatchEvent(new Event("load"));
      post({ loaded: { title: document.title } });
      window.addEventListener("focus", () => post({ focus: true }));
    });
  }

  function watchPage() {
    const loaded = () => post({ loaded: { title: document.title } });
    if (document.readyState === "complete") loaded(); else window.addEventListener("load", loaded, { once: true });
    window.addEventListener("focus", () => post({ focus: true }));
  }

  // ---- An agent's view of this window, in the form Q reads every screen (aria-snapshot.mjs): Playwright's ARIA
  // snapshot, "- role "name" [ref=eN]", one line per element that means something, indented by depth. The host names
  // each snapshot by the κ of its text and refuses an act on one that is stale; this side only reads and acts.
  const refOf = new WeakMap();
  const byRef = new Map();
  let nextRef = 0;
  const ROLES = { a: "link", button: "button", h1: "heading", h2: "heading", h3: "heading", h4: "heading", h5: "heading", h6: "heading", textarea: "textbox", select: "combobox", ul: "list", ol: "list", li: "listitem", img: "img", p: "paragraph", nav: "navigation", main: "main", header: "banner", footer: "contentinfo", article: "article", form: "form", table: "table", dialog: "dialog" };
  const roleOf = (el) => {
    const given = el.getAttribute("role");
    if (given) return given;
    const tag = el.localName;
    if (tag === "a") return el.hasAttribute("href") ? "link" : null;
    if (tag === "input") return ({ checkbox: "checkbox", radio: "radio", button: "button", submit: "button", reset: "button", range: "slider", search: "searchbox", hidden: null })[el.type] ?? "textbox";
    return ROLES[tag] ?? null;
  };
  const nameOf = (el, role) => {
    const label = el.getAttribute("aria-label") ?? (el.id && document.querySelector(`label[for="${CSS.escape(el.id)}"]`)?.textContent) ?? el.getAttribute("alt") ?? el.getAttribute("title") ?? el.getAttribute("placeholder");
    if (label) return label;
    return ["textbox", "combobox", "searchbox", "list", "table", "form", "main", "navigation", "banner", "contentinfo", "article", "dialog"].includes(role) ? "" : el.textContent ?? "";
  };
  const quote = (s) => JSON.stringify(String(s).replace(/\s+/g, " ").trim().slice(0, 200));
  const visible = (el) => { const style = getComputedStyle(el); return style.display !== "none" && style.visibility !== "hidden" && !el.hidden; };
  function ariaSnapshot() {
    const lines = [];
    const walk = (el, depth) => {
      for (const child of el.children) {
        if (["SCRIPT", "STYLE", "TEMPLATE", "NOSCRIPT"].includes(child.tagName) || !visible(child)) continue;
        const role = roleOf(child);
        if (!role) { walk(child, depth); continue; }
        if (!refOf.has(child)) { const ref = `e${(nextRef += 1)}`; refOf.set(child, ref); byRef.set(ref, child); }
        const name = nameOf(child, role);
        const attrs = [`ref=${refOf.get(child)}`];
        if (role === "heading") attrs.unshift(`level=${child.localName.slice(1) || child.getAttribute("aria-level") || 2}`);
        if (role === "checkbox" || role === "radio") attrs.unshift(child.checked ? "checked" : "unchecked");
        const value = ["textbox", "searchbox"].includes(role) ? `: ${quote(child.value ?? "")}` : "";
        lines.push(`${"  ".repeat(depth)}- ${role}${name ? ` ${quote(name)}` : ""} [${attrs.join("] [")}]${value}`);
        // A leaf's text is its name; containers go on into their children.
        if (!["link", "button", "heading", "paragraph", "textbox", "searchbox", "img", "checkbox", "radio", "slider"].includes(role)) walk(child, depth + 1);
      }
    };
    if (document.body) walk(document.body, 0);
    return lines.join("\n");
  }
  function drive({ id, op, ref, text }) {
    try {
      if (op === "snapshot") { post({ driven: { id, yaml: ariaSnapshot() } }); return; }
      const el = byRef.get(ref);
      if (!el || !el.isConnected) throw new Error(`no element ${ref} in this window`);
      if (op === "click") el.click();
      else if (op === "type") {
        el.focus();
        // Set as a person's typing sets it, through the element's own value setter, so frameworks hear it.
        const setter = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), "value")?.set;
        if (setter) setter.call(el, text); else el.textContent = text;
        el.dispatchEvent(new Event("input", { bubbles: true }));
        el.dispatchEvent(new Event("change", { bubbles: true }));
      } else throw new Error(`${op} is not something an agent does in a window`);
      post({ driven: { id } });
    } catch (error) { post({ driven: { id, error: String(error?.message ?? error) } }); }
  }

  function fromHost(message) {
    if (message.drive) { drive(message.drive); return; }
    if (message.load) { given ??= message.load; render(message.load); return; }
    if (message.ipc) {
      const event = { sender: ipcRenderer, senderId: 0, ports: [] };
      for (const listener of [...(listeners.get(message.ipc.channel) ?? [])]) listener(event, ...message.ipc.args);
      return;
    }
    if (message.answer) {
      const pending = invokes.get(message.answer.id);
      invokes.delete(message.answer.id);
      if (!pending) return;
      if (message.answer.error) pending.reject(Object.assign(new Error(`Error invoking remote method: ${message.answer.error.message}`), { code: message.answer.error.code, refusal: message.answer.error.refusal }));
      else pending.resolve(message.answer.value);
    }
  }
  const take = (p) => { port = p; port.onmessage = (e) => fromHost(e.data); for (const m of waiting.splice(0)) port.postMessage(m); };

  const handed = window[WINDOW];
  if (handed?.port) { delete window[WINDOW]; take(handed.port); return; }
  // On a preview origin: the host answers this window's hello with its port; the page loads meanwhile.
  const first = (event) => {
    if (event.source !== parent || port || event.data?.holospaceElectron !== 1 || !event.ports[0]) return;
    removeEventListener("message", first);
    take(event.ports[0]);
  };
  addEventListener("message", first);
  parent.postMessage({ holospaceElectronWindow: 1 }, "*");
  // The window's preload runs next, before any of the page's own scripts, as Electron runs it.
  const win = /^electron-window-(\d+)$/.exec(window.name)?.[1];
  if (win && document.readyState === "loading") document.write(`<script src="/__electron/preload.js?win=${win}"><\/script>`);
  watchPage();
})();
