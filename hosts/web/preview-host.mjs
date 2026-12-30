// Previews, the tab's side (holospace-preview/1). Each port a container's server listens on gets an origin of its own,
// <id>--<port>.<zone>, on a preview zone: any host serving the preview site (preview/site, pinned in
// preview/manifest.mjs) at every address of a wildcard name. A zone is used only once the files it serves hash to the
// pins (SHA-256), and zones are tried in order, so a host that is down or serves other bytes is passed over for the
// next: no one host is needed, and none is trusted for what it was not checked to serve. (A host still controls its
// own origin: the check catches a host that changed or broke, not one that serves the check one thing and the frame
// another.)
//
// For each port the tab frames the zone's relay page for that origin, unseen, and gives it a port; the origin's
// service worker sends every request of the preview's pages through the relay with a reply port, and the tab answers
// on it directly: the head, then the body as the server writes it. An HTML page gets the preview script
// (preview/site/__holospace/preview.mjs: errors to preview-message, reloadPreview) and any script the app set.
import { MANIFEST, PROTOCOL } from "./preview/manifest.mjs";
import { openWebSocket } from "./ws-client.mjs";
import { openAnswers } from "./browser-act.mjs";

const ORIGIN_LIST = "1 1 1 1 1 1\n1515151515151515151515151515151525252525252525253535353545454505";
const originJudge = openAnswers(ORIGIN_LIST);
const RUN = "run";
const WORKER_PATH = "/__holospace-node.mjs";
const SIZE_MAX = 32 * 1024 * 1024;
const KINDS = ["ready", "output", "data", "changes", "spawn", "netData", "netEnd", "netClose", "listen", "unlisten", "connect", "compiled", "childInput", "childEnd", "childKill", "childSend", "childDisconnect", "exit", "ipcOut", "ipcDisconnect", "listening", "listenError", "accept", "connected", "connectError", "child", "childExit", "childError", "childMessage", "childDisconnected"];
const refuse = (code, message) => failure(code, message);
const kindOf = (data) => data !== null && typeof data === "object" && !Array.isArray(data) && KINDS.find((k) => Object.hasOwn(data, k));
const sizeOf = (data) => { try { return JSON.stringify(data)?.length ?? SIZE_MAX + 1; } catch { return SIZE_MAX + 1; } };
const decide = (zone, pins, expected, listed, size, shell) => originJudge(zone, pins, expected, listed, size, shell);
const SAY = ["", "This project needs a preview zone, and none is available.", "The preview zone's files do not match the pins.", "The message is not from this project's frame and origin.", "The message is not one this project may send.", "A project does not run on the shell's origin."];

const failure = (code, message) => Object.assign(new Error(message), { code });
const hex = (buffer) => [...new Uint8Array(buffer)].map((b) => b.toString(16).padStart(2, "0")).join("");
const random = () => hex(crypto.getRandomValues(new Uint8Array(10)).buffer);
const HOP = new Set(["connection", "keep-alive", "transfer-encoding", "upgrade", "proxy-connection"]);

/**
 * `id` names this container's previews: a string, or a function asked each time one is needed (api.mjs gives the κ of
 * the app's files once they are known, base32, so the same files have the same origin; before that, a random one).
 * A zone may also give `prefix`, put before the name: the desktop app on Windows and Android answers
 * http://hologram.<name>.localhost, so its zone is { zone: "localhost", scheme: "http", prefix: "hologram." }.
 * `zones`: [{ zone, scheme?, prefix? }] or zone names ("preview.example.dev", or "localhost:8788" for a host on this machine,
 * scheme http). `fetchPort(port, path, init)` answers a request to a port (@holospace/api's holospace.fetch);
 * `connectPort(port, handlers)` opens a connection to it (handlers { data, end, close }; gives { write, end, destroy }
 * or null), for a page's WebSocket.
 * `script()` gives { scriptSrc, type, defer, async } or null; `errors()` "none" | "exceptions" | "all".
 * `onPassedOver(zone, error)` hears each zone passed over, and why. Gives { open(port) -> url, close(port), urlOf(port), previewIdOf(port), isPreviewOrigin(origin) }.
 */
export function createPreviewHost({ zones, fetchPort, connectPort = null, script = () => null, errors = () => "none", onPassedOver = () => {}, id = random(), nameOf = null, document: doc = globalThis.document, timeout = 20000 }) {
  const list = (zones ?? []).map((z) => (typeof z === "string" ? { zone: z, scheme: /^localhost(:\d+)?$/.test(z) ? "http" : "https" } : { scheme: "https", ...z }));
  if (list.length === 0) throw failure("preview.zone", "no preview zone is given");
  const checked = new Map(); // zone -> Promise<true> once its files hash to the pins
  const relays = new Map(); // port -> { frame, url, zone }
  const originOf = ({ zone, scheme, prefix = "" }, name) => `${scheme}://${prefix}${name}.${zone}`;
  const idNow = () => String(typeof id === "function" ? id() : id);
  // A preview's name for a part (a port, or "check"): `nameOf(part)` when given (space-source.mjs previewName), else <id>--<part>.
  const named = (part) => (typeof nameOf === "function" ? String(nameOf(part)) : `${idNow()}--${part}`);

  // A zone's files, held to the pins: fetched from one of its addresses, each hashed.
  const check = (z) => {
    const key = `${z.scheme}://${z.prefix ?? ""}${z.zone}`;
    if (!checked.has(key)) {
      checked.set(key, (async () => {
        const base = originOf(z, named("check"));
        await Promise.all(Object.entries(MANIFEST).filter(([path]) => path !== "/index.html").map(async ([path, pin]) => {
          const response = await fetch(`${base}${path}`, { cache: "no-cache", signal: AbortSignal.timeout(timeout) });
          if (!response.ok) throw failure("preview.zone", `${key}${path} answered ${response.status}`);
          const got = hex(await crypto.subtle.digest("SHA-256", await response.arrayBuffer()));
          if (got !== pin.sha256) throw failure("preview.integrity", `${key}${path} is not the pinned file (sha256 ${got}, pinned ${pin.sha256})`);
        }));
        return true;
      })());
      checked.get(key).catch(() => {});
    }
    return checked.get(key);
  };

  // Frames the relay of `origin` and connects it; resolves once it is ready to carry requests.
  const connect = (origin, port) => new Promise((resolve, reject) => {
    const frame = doc.createElement("iframe");
    frame.hidden = true;
    frame.title = `preview relay for port ${port}`;
    frame.src = `${origin}/__holospace/relay.html`;
    let done = false, tries = 0;
    const finish = (error) => { if (done) return; done = true; clearInterval(timer); if (error) { frame.remove(); reject(error); } else resolve(frame); };
    let held = null;
    const offer = () => {
      if (done) return;
      if ((tries += 1) > timeout / 250) { finish(failure("preview.relay", `the relay at ${origin} did not answer`)); return; }
      const channel = new MessageChannel();
      held = channel.port1;
      channel.port1.onmessage = ({ data }) => {
        if (data?.type === "failed") { finish(failure("preview.relay", `the relay at ${origin} could not start its service worker: ${data.message}`)); return; }
        if (data?.type !== "ready" || done) return;
        channel.port1.onmessage = ({ data: request, ports }) => {
          if (request?.protocol !== PROTOCOL) return;
          if (request.type === "request" && ports[0]) answer(port, origin, request, ports[0]);
          else if (request.type === "ws-open" && ports[0]) socket(port, request, ports[0]);
          else if (String(port) === RUN && (request.type === "worker-out" || request.type === "worker-ready" || request.type === "worker-error")) {
            const listed = request.type === "worker-out" ? Number(Boolean(kindOf(request.data))) : 1;
            const size = request.type === "worker-out" ? Number(sizeOf(request.data) <= SIZE_MAX) : 1;
            if (decide(1, 1, 1, listed, size, 0) !== 0) return;
            relays.get(RUN)?.hears?.get(request.id)?.(request);
          }
        };
        frame.port = held;
        finish();
      };
      try { frame.contentWindow?.postMessage({ protocol: PROTOCOL, type: "connect" }, origin, [channel.port2]); } catch { /* not loaded */ }
    };
    const timer = setInterval(offer, 250);
    frame.addEventListener("load", offer);
    (doc.body ?? doc.documentElement).append(frame);
  });

  // One request from a preview: answered by the port's server, streamed back to the service worker.
  async function answer(port, origin, request, reply) {
    if (String(port) === RUN) {
      try {
        const response = request.path === WORKER_PATH || request.path.startsWith(`${WORKER_PATH}?`)
          ? await fetch(new URL("./node-worker.bundle.mjs", import.meta.url))
          : new Response("not found", { status: 404, headers: { "content-type": "text/plain" } });
        const out = [["content-type", "text/javascript; charset=utf-8"], ["cross-origin-resource-policy", "same-origin"], ["cross-origin-embedder-policy", "require-corp"]];
        reply.postMessage({ type: "head", status: response.status, statusText: response.statusText, headers: out });
        if (response.body) {
          const reader = response.body.getReader();
          for (;;) { const { done, value } = await reader.read(); if (done) break; const bytes = value.byteOffset === 0 && value.byteLength === value.buffer.byteLength ? value.buffer : value.slice().buffer; reply.postMessage({ type: "chunk", bytes }, [bytes]); }
        }
        reply.postMessage({ type: "end" });
      } catch (error) { reply.postMessage({ type: "error", message: String(error?.message ?? error) }); }
      return;
    }
    let cancelled = false;
    reply.onmessage = ({ data }) => { if (data?.type === "cancel") cancelled = true; };
    try {
      const headers = new Headers();
      for (const [name, value] of request.headers) { try { headers.append(name, value); } catch { /* not sendable */ } }
      const response = await fetchPort(port, request.path, { method: request.method, headers, body: request.body ?? undefined });
      const out = [...response.headers].filter(([name]) => !HOP.has(name));
      // An isolated project page (sw.js) may frame only pages that say they may be embedded so: a preview inside one
      // says so, unless its server already said otherwise.
      if (globalThis.crossOriginIsolated) {
        if (!response.headers.has("cross-origin-embedder-policy")) out.push(["cross-origin-embedder-policy", "require-corp"]);
        if (!response.headers.has("cross-origin-resource-policy")) out.push(["cross-origin-resource-policy", "cross-origin"]);
      }
      const type = response.headers.get("content-type") ?? "";
      if (/^text\/html\b/i.test(type) && !response.headers.get("content-encoding") && response.body) {
        // An HTML page: whole, with the preview script put first in its head.
        const html = inject(await response.text(), port);
        const bytes = new TextEncoder().encode(html);
        reply.postMessage({ type: "head", status: response.status, statusText: response.statusText, headers: out.filter(([name]) => name !== "content-length") });
        reply.postMessage({ type: "chunk", bytes: bytes.buffer }, [bytes.buffer]);
        reply.postMessage({ type: "end" });
        return;
      }
      reply.postMessage({ type: "head", status: response.status, statusText: response.statusText, headers: out });
      if (response.body) {
        const reader = response.body.getReader();
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          if (cancelled) { reader.cancel().catch(() => {}); break; }
          const bytes = value.byteOffset === 0 && value.byteLength === value.buffer.byteLength ? value.buffer : value.slice().buffer;
          reply.postMessage({ type: "chunk", bytes }, [bytes]);
        }
      }
      reply.postMessage({ type: "end" });
    } catch (error) {
      reply.postMessage({ type: "error", message: `${request.method} ${request.path} on port ${port}: ${error?.message ?? error}` });
    }
  }

  // A page's WebSocket to its own origin: a WebSocket to the port's server, its messages passed both ways.
  function socket(port, request, page) {
    if (!connectPort) { page.postMessage({ type: "close", code: 1006, reason: "this tab gives previews no sockets", wasClean: false }); return; }
    const ws = openWebSocket({
      connect: (h) => connectPort(port, { data: h.data, end: h.end, close: h.close }) ?? (queueMicrotask(() => h.refused("ECONNREFUSED")), { write() {}, end() {}, destroy() {} }),
      // No Origin: the tunnel reaches the server only from its own preview's page, and a dev server checks a browser's
      // Origin against localhost, which a preview zone is not; its token (in the path) still holds.
      host: `localhost:${port}`, path: request.path, protocols: request.protocols ?? [],
      on: {
        open: (protocol) => page.postMessage({ type: "open", protocol }),
        message: (data) => { if (typeof data === "string") page.postMessage({ type: "message", data }); else { const buffer = data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength); page.postMessage({ type: "message", data: buffer }, [buffer]); } },
        error: () => page.postMessage({ type: "error" }),
        close: (code, reason, wasClean) => { page.postMessage({ type: "close", code, reason, wasClean }); page.close(); },
      },
    });
    page.onmessage = ({ data }) => {
      if (data?.type === "send") ws.send(typeof data.data === "string" ? data.data : new Uint8Array(data.data));
      else if (data?.type === "close") ws.close(data.code, data.reason);
    };
  }

  const previewIdOf = (port) => named(port);
  function inject(html, port) {
    const tags = [`<script type="module" src="/__holospace/preview.mjs?id=${encodeURIComponent(previewIdOf(port))}&port=${port}&errors=${encodeURIComponent(errors())}"></script>`];
    const own = script();
    if (own?.scriptSrc) {
      const attributes = [own.type ? ` type="${own.type === "importmap" ? "importmap" : "module"}"` : "", own.defer ? " defer" : "", own.async ? " async" : ""].join("");
      tags.push(`<script${attributes}>${String(own.scriptSrc).replace(/<\/script/gi, "<\\/script")}</script>`);
    }
    const at = html.search(/<head\b[^>]*>/i);
    if (at >= 0) { const end = html.indexOf(">", at) + 1; return html.slice(0, end) + tags.join("") + html.slice(end); }
    const doctype = /^\s*<!doctype[^>]*>/i.exec(html);
    return doctype ? doctype[0] + tags.join("") + html.slice(doctype[0].length) : tags.join("") + html;
  }

  return {
    get id() { return idNow(); },
    previewIdOf,
    /** Opens the preview of `port`: the first zone whose files hold to the pins and whose relay answers. Gives its URL. */
    async open(port) {
      if (relays.has(port)) return relays.get(port).url;
      const reasons = [];
      for (const z of list) {
        try {
          await check(z);
          const origin = originOf(z, previewIdOf(port));
          const frame = await connect(origin, port);
          const url = `${origin}/`;
          relays.set(port, { frame, url, zone: z });
          return url;
        } catch (error) { reasons.push(error.message); onPassedOver(z, error); }
      }
      throw failure("preview.unavailable", `no preview zone could serve port ${port}: ${reasons.join("; ")}`);
    },
    close(port) { const relay = relays.get(port); relays.delete(port); relay?.frame.remove(); },
    urlOf: (port) => relays.get(port)?.url ?? null,
    /** Whether a message's origin is one of this container's previews. */
    isPreviewOrigin(origin) { return [...relays.values()].some((r) => r.url.startsWith(`${origin}/`)); },
    closeAll() { for (const port of [...relays.keys()]) this.close(port); },
    originOfProject() { return relays.get(RUN)?.url ? new URL(relays.get(RUN).url).origin : null; },
    decide,
    SAY,
    /** Opens this project's run origin and starts a program worker there. Never starts one on the shell's origin. */
    async startWorker() {
      const shell = 0;
      if (decide(Number(list.length > 0), 1, 1, 1, 1, shell) === 1) throw refuse("preview.zone", SAY[1]);
      if (relays.has(RUN)) { /* already open */ }
      else {
        const reasons = [];
        let opened = false;
        for (const z of list) {
          try {
            await check(z);
            if (decide(1, 1, 1, 1, 1, 0) !== 0) throw refuse("preview.integrity", SAY[2]);
            const origin = originOf(z, named(RUN));
            const frame = await connect(origin, RUN);
            relays.set(RUN, { frame, url: `${origin}/`, zone: z, hears: new Map(), port: frame.port });
            opened = true;
            break;
          } catch (error) { reasons.push(error.message); onPassedOver(z, error); }
        }
        if (!opened) throw refuse("preview.unavailable", `${SAY[1]} ${reasons.join("; ")}`.trim());
      }
      const relay = relays.get(RUN);
      const id = random();
      const href = `${new URL(relay.url).origin}${WORKER_PATH}`;
      return new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(refuse("preview.relay", "the project's worker did not start")), timeout);
        const pending = [];
        let sink = null, fail = null;
        relay.hears.set(id, (request) => {
          if (request.type === "worker-ready") {
            clearTimeout(timer);
            resolve({
              post: (m, transfer = []) => relay.port.postMessage({ protocol: PROTOCOL, type: "worker-in", id, data: m }, transfer),
              end: () => { relay.port.postMessage({ protocol: PROTOCOL, type: "worker-end", id }); relay.hears.delete(id); },
              set onmessage(f) { sink = f; for (const heard of pending.splice(0)) if (heard.type === "worker-out") f(heard.data); },
              set onerror(f) { fail = f; },
            });
          } else if (request.type === "worker-error") { clearTimeout(timer); if (fail) fail(new Error(request.message)); else reject(refuse("preview.worker", request.message)); }
          else if (request.type === "worker-out") { if (sink) sink(request.data); else pending.push(request); }
        });
        relay.port.postMessage({ protocol: PROTOCOL, type: "worker-start", id, href });
      });
    },
  };
}
