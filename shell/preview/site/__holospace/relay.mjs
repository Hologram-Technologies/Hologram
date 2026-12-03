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
  port.postMessage({ type: "ready", origin: location.origin });
});
