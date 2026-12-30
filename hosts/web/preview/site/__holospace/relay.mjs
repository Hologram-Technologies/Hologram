// The preview origin's relay (holospace-preview/1), framed by the Holospace tab whose server this origin shows. It
// installs the origin's service worker, takes the one port the framing tab offers, and hands each request the worker
// sends it to the tab with the worker's own reply port, so the tab answers the worker directly: one hop each way.
// It takes a port only from the page that framed it, and only the first one.
const PROTOCOL = "holospace-preview/1";
let tab = null;
const pending = [];

const registered = navigator.serviceWorker.register("/__holospace-sw.js", { scope: "/", updateViaCache: "none" }).then(() => navigator.serviceWorker.ready);

// Requests from the worker: to the tab, with the worker's reply port.
navigator.serviceWorker.addEventListener("message", (event) => {
  if (event.data?.protocol !== PROTOCOL || (event.data.type !== "request" && event.data.type !== "ws-open")) return;
  const [reply] = event.ports;
  if (tab) tab.postMessage(event.data, event.data.body ? [reply, event.data.body] : [reply]);
  else pending.push(event);
});
navigator.serviceWorker.startMessages?.();

window.addEventListener("message", async (event) => {
  if (event.source !== window.parent || event.data?.protocol !== PROTOCOL || event.data.type !== "connect" || tab) return;
  const [port] = event.ports;
  if (!port) return;
  tab = port;
  try { await registered; } catch (error) { port.postMessage({ type: "failed", message: String(error?.message ?? error) }); return; }
  for (const queued of pending.splice(0)) tab.postMessage(queued.data, queued.data.body ? [queued.ports[0], queued.data.body] : [queued.ports[0]]);
  const workers = new Map();
  port.onmessage = (event) => {
    const data = event.data;
    if (data?.protocol !== PROTOCOL) return;
    if (data.type === "worker-start" && typeof data.id === "string" && typeof data.href === "string") {
      try {
        const worker = new Worker(data.href, { type: "module" });
        workers.set(data.id, worker);
        worker.onmessage = (e) => port.postMessage({ protocol: PROTOCOL, type: "worker-out", id: data.id, data: e.data }, e.ports);
        worker.onerror = (e) => { e.preventDefault?.(); port.postMessage({ protocol: PROTOCOL, type: "worker-error", id: data.id, message: String(e.message || "Programs can't run here.") }); };
        port.postMessage({ protocol: PROTOCOL, type: "worker-ready", id: data.id });
      } catch (error) { port.postMessage({ protocol: PROTOCOL, type: "worker-error", id: data.id, message: String(error?.message ?? error) }); }
      return;
    }
    if (data.type === "worker-in" && workers.has(data.id)) { workers.get(data.id).postMessage(data.data, event.ports); return; }
    if (data.type === "worker-end" && workers.has(data.id)) { workers.get(data.id).terminate(); workers.delete(data.id); }
  };
  port.postMessage({ type: "ready", origin: location.origin });
});
