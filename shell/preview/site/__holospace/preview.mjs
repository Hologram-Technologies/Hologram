// Put in every HTML page a preview serves (holospace-preview/1), as WebContainers puts its own: the page tells the
// window that frames it what went wrong (an uncaught exception, an unhandled rejection, and with errors=all a
// console.error), as @holospace/api's preview-message event gives it, and reloads when that window asks (reloadPreview).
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
// reloadPreview: a soft reload when the framing window asks, said back so it need not reload the frame itself.
window.addEventListener("message", (event) => {
  if (event.source !== window.parent || event.data?.protocol !== PROTOCOL || event.data.type !== "reload") return;
  event.source.postMessage({ protocol: PROTOCOL, type: "reloading" }, "*");
  location.reload();
});
