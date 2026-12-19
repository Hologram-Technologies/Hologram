// Put in every HTML page a preview serves (holospace-preview/1), as WebContainers puts its own: the page tells the
// window that frames it what went wrong (an uncaught exception, an unhandled rejection, and with errors=all a
// console.error), as @holospace/api's preview-message event gives it, and reloads when that window asks (reloadPreview).
// A WebSocket to the page's own origin (a dev server's hot reload) goes to the tab whose server it is: its port goes
// through the origin's service worker and relay once, then the page and the tab talk over it directly. Any other
// WebSocket is the browser's own.
// Its settings come in its own address: ?id=<previewId>&port=<port>&errors=none|exceptions|all.
const PROTOCOL = "holospace-preview/1";
const settings = new URL(import.meta.url).searchParams;
const previewId = settings.get("id") ?? location.host;
const port = Number(settings.get("port") ?? (location.hostname.match(/--(\d+)\./)?.[1] ?? 0));
const errors = settings.get("errors") ?? "none";
const where = () => ({ previewId, port, pathname: location.pathname, search: location.search, hash: location.hash });
const tell = (message) => { if (window.parent !== window) { try { window.parent.postMessage({ ...message, ...where() }, "*"); } catch { /* not cloneable */ } } };
const text = (value) => { try { return typeof value === "string" ? value : value instanceof Error ? `${value.name}: ${value.message}` : JSON.stringify(value); } catch { return String(value); } };

if (errors === "exceptions" || errors === "all") {
  window.addEventListener("error", (event) => tell({ type: "PREVIEW_UNCAUGHT_EXCEPTION", message: event.message ?? text(event.error), stack: event.error?.stack }));
  window.addEventListener("unhandledrejection", (event) => tell({ type: "PREVIEW_UNHANDLED_REJECTION", message: text(event.reason), stack: event.reason?.stack }));
}
if (errors === "all") {
  const original = console.error.bind(console);
  console.error = (...args) => { tell({ type: "PREVIEW_CONSOLE_ERROR", args: args.map(text), stack: new Error().stack ?? "" }); original(...args); };
}
const NativeWebSocket = window.WebSocket;
class TunnelWebSocket extends EventTarget {
  static CONNECTING = 0; static OPEN = 1; static CLOSING = 2; static CLOSED = 3;
  CONNECTING = 0; OPEN = 1; CLOSING = 2; CLOSED = 3;
  #port; #queue = [];
  constructor(url, protocols = []) {
    super();
    this.url = url.href;
    this.protocol = "";
    this.extensions = "";
    this.binaryType = "blob";
    this.bufferedAmount = 0;
    this.readyState = 0;
    this.onopen = this.onmessage = this.onclose = this.onerror = null;
    const channel = new MessageChannel();
    this.#port = channel.port1;
    this.#port.onmessage = ({ data }) => this.#heard(data);
    const controller = navigator.serviceWorker?.controller;
    const asked = { protocol: PROTOCOL, type: "ws-open", path: `${url.pathname}${url.search}`, protocols: [].concat(protocols).map(String), origin: location.origin };
    if (controller) controller.postMessage(asked, [channel.port2]);
    else queueMicrotask(() => this.#heard({ type: "close", code: 1006, reason: "this page is not served through its preview's service worker", wasClean: false }));
  }
  #fire(type, init = {}) {
    const event = type === "message" ? new MessageEvent("message", { data: init.data, origin: new URL(this.url).origin }) : type === "close" ? new CloseEvent("close", init) : new Event(type);
    this[`on${type}`]?.call(this, event);
    this.dispatchEvent(event);
  }
  #heard(data) {
    if (data.type === "open") { this.readyState = 1; this.protocol = data.protocol ?? ""; for (const item of this.#queue.splice(0)) this.#port.postMessage(item); this.#fire("open"); }
    else if (data.type === "message") {
      const value = typeof data.data === "string" ? data.data : this.binaryType === "arraybuffer" ? data.data : new Blob([data.data]);
      this.#fire("message", { data: value });
    }
    else if (data.type === "error") this.#fire("error");
    else if (data.type === "close") { if (this.readyState === 3) return; this.readyState = 3; this.#port.close(); this.#fire("close", { code: data.code ?? 1006, reason: data.reason ?? "", wasClean: Boolean(data.wasClean) }); }
  }
  send(data) {
    if (this.readyState === 0) throw new DOMException("Still in CONNECTING state.", "InvalidStateError");
    if (this.readyState !== 1) return;
    const message = (bytes) => ({ type: "send", data: bytes });
    if (typeof data === "string") this.#port.postMessage(message(data));
    else if (data instanceof Blob) data.arrayBuffer().then((buffer) => this.#port.postMessage(message(buffer), [buffer]));
    else { const copy = ArrayBuffer.isView(data) ? data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength) : data.slice(0); this.#port.postMessage(message(copy), [copy]); }
  }
  close(code, reason) {
    if (this.readyState >= 2) return;
    this.readyState = 2;
    this.#port.postMessage({ type: "close", code, reason });
  }
}
// To this origin through the tunnel; anywhere else as the browser opens it.
function WebSocketHere(url, protocols) {
  const at = new URL(url, location.href);
  if ((at.protocol === "ws:" || at.protocol === "wss:" || at.protocol === location.protocol) && at.host === location.host) return new TunnelWebSocket(at, protocols);
  return protocols === undefined ? new NativeWebSocket(url) : new NativeWebSocket(url, protocols);
}
Object.assign(WebSocketHere, { CONNECTING: 0, OPEN: 1, CLOSING: 2, CLOSED: 3, prototype: NativeWebSocket.prototype });
window.WebSocket = WebSocketHere;

// reloadPreview: a soft reload when the framing window asks, said back so it need not reload the frame itself.
window.addEventListener("message", (event) => {
  if (event.source !== window.parent || event.data?.protocol !== PROTOCOL || event.data.type !== "reload") return;
  event.source.postMessage({ protocol: PROTOCOL, type: "reloading" }, "*");
  location.reload();
});
