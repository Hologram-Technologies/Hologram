// One window of a Tauri app in a tab (hosts/web/tauri/host.mjs), run in its sandboxed frame (window.html). It supplies what
// Tauri's own scripts call on window.__TAURI_INTERNALS__ (ipc, metadata, the path plugin's separators), runs those
// scripts unchanged in the order a Tauri webview runs them (core.js, then @tauri-apps/api's global bundle and each
// plugin's own script when the app asks for withGlobalTauri), then writes the app's page from blob: URLs. Every call
// goes to the host over the one MessagePort it handed over; this script decides nothing.
(() => {
  "use strict";
  const port = window[Symbol.for("holospace.tauri.window")].port;
  const internals = {};
  Object.defineProperty(window, "__TAURI_INTERNALS__", { value: internals, configurable: false });
  // A call: posted as it is (bytes stay bytes), with the headers the plugin set (fs writes and http fetch carry their
  // arguments there). The host answers by the call's callback or error id, which core.js's runCallback then runs.
  Object.defineProperty(internals, "ipc", {
    value: ({ cmd, callback, error, payload, options }) => {
      const headers = options?.headers instanceof Headers ? Object.fromEntries(options.headers) : { ...(options?.headers ?? {}) };
      const bytes = payload instanceof ArrayBuffer ? new Uint8Array(payload) : ArrayBuffer.isView(payload) ? new Uint8Array(payload.buffer, payload.byteOffset, payload.byteLength) : null;
      port.postMessage({ ipc: { cmd, callback, error, args: bytes ? null : payload, bytes, headers } });
    },
  });
  // Event listeners by event and id, as Tauri's event plugin keeps them (crates/tauri/src/event/mod.rs).
  const LISTENERS = "__TAURI_HOLOGRAM_LISTENERS__";
  Object.defineProperty(window, LISTENERS, { value: {} });
  Object.defineProperty(window, "__TAURI_EVENT_PLUGIN_INTERNALS__", {
    value: {
      unregisterListener(event, id) {
        const listener = window[LISTENERS][event]?.[id];
        if (listener) { window.__TAURI_INTERNALS__.unregisterCallback(listener.handlerId); delete window[LISTENERS][event][id]; }
      },
    },
  });

  // Firefox has no Request.prototype.body, which the http plugin's own script reads to send a request's body. Here it
  // is the request's bytes as a stream (null for GET and HEAD, as the platform gives it), read from a clone.
  if (typeof Request === "function" && !("body" in Request.prototype)) {
    Object.defineProperty(Request.prototype, "body", {
      configurable: true,
      get() {
        if (this.method === "GET" || this.method === "HEAD") return null;
        const copy = this.clone();
        return new ReadableStream({ async start(c) { const b = new Uint8Array(await copy.arrayBuffer()); if (b.length) c.enqueue(b); c.close(); } });
      },
    });
  }

  const run = (source) => new Promise((done, fail) => {
    const script = document.createElement("script");
    script.src = URL.createObjectURL(new Blob([source], { type: "text/javascript" }));
    script.onload = () => done();
    script.onerror = () => fail(new Error("a Tauri script did not run"));
    document.head.append(script);
  });

  const TYPES = { ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".html": "text/html", ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".gif": "image/gif", ".webp": "image/webp", ".ico": "image/x-icon", ".woff": "font/woff", ".woff2": "font/woff2", ".ttf": "font/ttf", ".wasm": "application/wasm" };
  const typeOf = (path) => TYPES[(/\.[^./]+$/.exec(path) ?? [""])[0].toLowerCase()] ?? "application/octet-stream";

  // The app's page, built with the DOM from its files as blob: URLs (as electron/renderer.js builds an Electron
  // window's). A module script's own imports of the app's files are not followed: a blob: URL has no folder to resolve
  // them against. An app that needs them runs on a preview origin of its own instead.
  function render({ html, file, files }) {
    const urls = new Map();
    const pathOf = (ref, from) => {
      if (!ref || ref.startsWith("#") || /^[a-z][a-z0-9+.-]*:/i.test(ref)) return null;
      try { return decodeURIComponent(new URL(ref, `file://${from}`).pathname); } catch { return null; }
    };
    const blobOf = (path) => {
      if (!(path in files)) return null;
      if (!urls.has(path)) {
        let body = files[path];
        if (typeOf(path) === "text/css") body = new TextDecoder().decode(body).replace(/url\(\s*(['"]?)([^'")]+)\1\s*\)/g, (whole, q, ref) => { const u = blobOf(pathOf(ref, path)); return u ? `url(${q}${u}${q})` : whole; });
        urls.set(path, URL.createObjectURL(new Blob([body], { type: typeOf(path) })));
      }
      return urls.get(path);
    };
    const doc = new DOMParser().parseFromString(html, "text/html");
    for (const meta of doc.querySelectorAll("meta[http-equiv]")) if (/^content-security-policy$/i.test(meta.getAttribute("http-equiv"))) meta.remove();
    for (const el of doc.querySelectorAll("[src], link[href]")) {
      const attr = el.hasAttribute("src") ? "src" : "href";
      const u = blobOf(pathOf(el.getAttribute(attr), file));
      if (u) el.setAttribute(attr, u);
    }
    for (const script of doc.querySelectorAll("script:not([src])")) {
      script.setAttribute("src", URL.createObjectURL(new Blob([script.textContent], { type: script.type === "module" ? "text/javascript" : "text/javascript" })));
      script.textContent = "";
    }
    const fresh = [...doc.querySelectorAll("script")].map((old) => {
      const script = document.createElement("script");
      for (const { name, value } of old.attributes) script.setAttribute(name, value);
      script.async = false;
      old.replaceWith(doc.createComment("holospace-script"));
      return script;
    });
    // Tauri's own scripts already ran in this document's head; the app's page replaces the body and the head's content.
    document.title = doc.title;
    document.head.append(...[...doc.head.childNodes].map((n) => document.importNode(n, true)));
    document.body.replaceWith(document.importNode(doc.body, true));
    const marks = [];
    const walker = document.createTreeWalker(document.documentElement, NodeFilter.SHOW_COMMENT);
    for (let n = walker.nextNode(); n; n = walker.nextNode()) if (n.data === "holospace-script") marks.push(n);
    const loaded = fresh.map((script, i) => new Promise((done) => {
      script.addEventListener("load", done, { once: true });
      script.addEventListener("error", done, { once: true });
      marks[i].replaceWith(script);
    }));
    Promise.all(loaded).then(() => {
      document.dispatchEvent(new Event("DOMContentLoaded", { bubbles: true }));
      window.dispatchEvent(new Event("load"));
      port.postMessage({ loaded: { title: document.title } });
    });
  }

  port.onmessage = async ({ data }) => {
    if (data.load) {
      const { load } = data;
      Object.defineProperty(internals, "metadata", { value: { currentWindow: { label: load.label }, currentWebview: { windowLabel: load.label, label: load.label } } });
      Object.defineProperty(internals, "plugins", { value: { path: { sep: "/", delimiter: ":" } } });
      for (const source of load.scripts) await run(source);
      render(load);
    } else if (data.answer) {
      const { id, value } = data.answer;
      window.__TAURI_INTERNALS__.runCallback(id, value);
    } else if (data.event) {
      // An event to this window's listeners: each one's handler runs with { event, id, payload }.
      const { event, payload, ids } = data.event;
      const listeners = window[LISTENERS][event] ?? {};
      for (const id of ids) if (listeners[id]) window.__TAURI_INTERNALS__.runCallback(listeners[id].handlerId, { event, id, payload });
    } else if (data.listening) {
      const { event, id, handlerId } = data.listening;
      (window[LISTENERS][event] ??= {})[id] = { handlerId };
    }
  };
  port.postMessage({ ready: true });
})();
