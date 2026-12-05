// The holospaces router extension's content role, from a page: a CORS-free fetch of a URL the page itself
// may not fetch (Hologram's spaces/holospaces-browser/extension, background.js, port "holospaces-content"). Only a page
// the extension lists in its externally_connectable can reach it, and only when the visitor installed it.
//
// routerFetch(extensionId, url, { method, headers, body }) resolves to { status, statusText, headers, body, url,
// redirected } (body a Uint8Array, headers [name, value] pairs), or null when there is no extension to ask; it
// rejects, saying why, when the extension cannot make the request or the fetch failed. A third argument that is
// a plain object of headers (the first form) is taken as the headers of a GET.
//
// What it asks of the extension, for a guest's request, is a fetch that carries nothing of the visitor's:
// credentials "omit" (no cookie, no HTTP authentication of the visitor's reaches a site through the guest) and
// cache "no-store" (what the guest fetches stays out of the browser's cache). Redirects are followed by the extension
// (a service worker's fetch with redirect "manual" sees only an opaque answer), and the URL it ended at comes back,
// for machine-net.mjs to hand the guest a redirect of its own. Bodies cross the port as base64 (a port's messages are
// JSON). An extension older than this protocol (no `headers` in its answer's head) is asked GETs and HEADs only.

let port = null;
let next = 0;
const pending = new Map();
// Whether the extension answered with the second protocol's head (headers, status text, the URL it ended at).
let speaksV2 = false;

const toBase64 = (bytes) => {
  let s = "";
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
};
const fromBase64 = (text) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0));

function channel(extensionId) {
  if (port) return port;
  if (!extensionId || typeof chrome === "undefined" || !chrome.runtime?.connect) return null;
  try {
    port = chrome.runtime.connect(extensionId, { name: "holospaces-content" });
  } catch {
    return null;
  }
  port.onMessage.addListener((m) => {
    const p = pending.get(m.id);
    if (!p) return;
    if (m.type === "head") {
      p.status = m.status;
      if (Array.isArray(m.headers)) {
        speaksV2 = true;
        Object.assign(p, { headers: m.headers, statusText: m.statusText ?? "", url: m.url ?? null, redirected: Boolean(m.redirected) });
      } else if (m.contentType) p.headers = [["content-type", m.contentType]];
    } else if (m.type === "chunk") p.chunks.push(typeof m.b64 === "string" ? fromBase64(m.b64) : Uint8Array.from(m.bytes));
    else if (m.type === "end") {
      pending.delete(m.id);
      const body = new Uint8Array(p.chunks.reduce((n, c) => n + c.length, 0));
      let o = 0;
      for (const c of p.chunks) { body.set(c, o); o += c.length; }
      p.resolve({ status: p.status, statusText: p.statusText ?? "", headers: p.headers ?? [], body, url: p.url ?? null, redirected: p.redirected ?? false });
    } else if (m.type === "error") {
      pending.delete(m.id);
      p.reject(new Error(`the router extension: ${m.error ?? "the fetch failed"}`));
    }
  });
  port.onDisconnect.addListener(() => {
    port = null;
    for (const [, p] of pending) p.reject(new Error("the router extension went away"));
    pending.clear();
  });
  return port;
}

export function routerFetch(extensionId, url, init = {}) {
  const asked = "method" in init || "body" in init || Array.isArray(init.headers) ? init : { headers: init };
  const method = (asked.method ?? "GET").toUpperCase();
  const headers = Array.isArray(asked.headers) ? asked.headers : Object.entries(asked.headers ?? {});
  const body = asked.body && asked.body.length ? new Uint8Array(asked.body) : null;
  const to = channel(extensionId);
  if (!to) return Promise.resolve(null);
  if (!speaksV2 && (body || (method !== "GET" && method !== "HEAD"))) {
    return Promise.reject(new Error(`the router extension installed fetches GETs only; ${method} needs a newer one`));
  }
  const id = ++next;
  return new Promise((resolve, reject) => {
    pending.set(id, { chunks: [], status: 0, resolve, reject });
    try {
      to.postMessage({ type: "fetch", v: 2, id, url, method, headers, body: body ? toBase64(body) : null, credentials: "omit", cache: "no-store", redirect: "follow" });
    } catch (e) {
      pending.delete(id);
      reject(e);
    }
  });
}
