// The preview origin's service worker (holospace-preview/1). Every request of this origin's pages, but the preview's
// own files under /__holospace/, is answered by the Holospace tab whose server it is: the request goes to the relay
// page of this origin (relay.html, framed by that tab), with a port the tab answers on directly: the head, then the
// body as it comes, chunk by chunk. Nothing is answered from anywhere else, and nothing is kept.
const PROTOCOL = "holospace-preview/1";
const ANSWER_WITHIN = 30000;

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

// A page's WebSocket (preview.mjs): its port goes on to the relay, and from there to the tab, which then talks to the
// page directly over it.
self.addEventListener("message", (event) => {
  if (event.data?.protocol !== PROTOCOL || event.data.type !== "ws-open" || !event.ports[0]) return;
  event.waitUntil(relayClient().then((client) => {
    if (client) client.postMessage(event.data, [event.ports[0]]);
    else event.ports[0].postMessage({ type: "close", code: 1006, reason: "no Holospace tab serves this preview now", wasClean: false });
  }));
});

self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname === "/__holospace-sw.js" || url.pathname.startsWith("/__holospace/")) return;
  event.respondWith(relay(event.request));
});

const page = (status, title, text) => new Response(`<!doctype html><meta charset="utf-8"><title>${title}</title><body style="font:14px system-ui;margin:2em;color:#444"><h1 style="font-size:16px">${title}</h1><p>${text}</p>`, { status, headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" } });

// The relay of this origin that a Holospace tab has connected; the newest when there are several.
async function relayClient() {
  const all = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
  return all.filter((c) => new URL(c.url).pathname === "/__holospace/relay.html").at(-1) ?? null;
}

async function relay(request) {
  const client = await relayClient();
  if (!client) return page(503, "No Holospace tab serves this preview now", "Open the project in its Holospace tab, then reload.");
  const body = request.method === "GET" || request.method === "HEAD" ? null : await request.arrayBuffer();
  const url = new URL(request.url);
  const channel = new MessageChannel();
  return new Promise((resolve) => {
    let controller = null, answered = false;
    const timer = setTimeout(() => { if (!answered) { answered = true; resolve(page(504, "The Holospace tab did not answer", `No answer for ${url.pathname} within ${ANSWER_WITHIN / 1000} s.`)); } channel.port1.close(); }, ANSWER_WITHIN);
    channel.port1.onmessage = ({ data }) => {
      if (data.type === "head") {
        answered = true;
        clearTimeout(timer);
        const empty = request.method === "HEAD" || [101, 103, 204, 205, 304].includes(data.status);
        const stream = empty ? null : new ReadableStream({ start: (c) => { controller = c; }, cancel: () => { channel.port1.postMessage({ type: "cancel" }); channel.port1.close(); } });
        resolve(new Response(stream, { status: data.status === 101 ? 200 : data.status, statusText: data.statusText, headers: data.headers }));
      } else if (data.type === "chunk") { try { controller?.enqueue(new Uint8Array(data.bytes)); } catch { /* cancelled */ } }
      else if (data.type === "end") { try { controller?.close(); } catch { /* closed */ } channel.port1.close(); }
      else if (data.type === "error") {
        clearTimeout(timer);
        if (!answered) { answered = true; resolve(page(502, "The preview's server did not answer", String(data.message))); }
        else { try { controller?.error(new Error(data.message)); } catch { /* closed */ } }
        channel.port1.close();
      }
    };
    const message = { protocol: PROTOCOL, type: "request", method: request.method, path: `${url.pathname}${url.search}`, headers: [...request.headers], body };
    client.postMessage(message, body ? [channel.port2, body] : [channel.port2]);
  });
}
