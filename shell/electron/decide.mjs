// Electron apps in a tab: the one decision every window, file and network request of an app goes through.
//
// An app's authority is the `hologram` block of its package.json and nothing else (capabilitiesOf). Each act the shim
// is asked to do is a request ({ kind, ...facts }, one of REQUESTS), and decide(request, capabilities) answers
// { allow: true } or { allow: false, refusal } with a refusal named in REFUSALS. Nothing in host.mjs, main.cjs or
// window.html acts before asking it.
//
// PENDING KERNEL WORD: this table is a stand-in, to be replaced by a proved LexLean kernel word (`electron`), pinned in
// kernels/kernel.json beside the others and asked through kernel.mjs as they are. The LexLean session writing it owns
// the capability schema and the refusal names; every request below is one request line of that word (lineOf), field
// for field, so the swap changes the body of decide() and nothing that calls it. Until then the table is held to the
// same lines by test/electron.test.mjs.

/** Each request kind and its facts, in the order a kernel line puts them. */
export const REQUESTS = Object.freeze({
  "window.open": ["open"], // how many of the app's windows are open now
  "window.load": ["target"], // app (a file inside the app), outside (a file outside it), remote (a URL)
  "file.open": [], // show the open dialog
  "file.save": [], // show the save dialog
  "file.write": ["granted"], // a write that leaves the container for the person's files: granted (picked) or not
  "file.app": [], // a write to the app's own files, mounted read-only
  "network.fetch": ["listed"], // net.fetch / net.request to an origin: listed in the capabilities or not
  "external.open": ["listed"], // shell.openExternal to an origin: listed or not
  "ipc.sync": [], // ipcRenderer.sendSync
  "protocol.custom": [], // protocol.handle, registerSchemesAsPrivileged and the like
  "updater.auto": [], // autoUpdater
  "tray": [], // new Tray
  "shortcut.global": [], // globalShortcut
  "menu.native": [], // Menu.buildFromTemplate, setApplicationMenu(menu), popup
  "addon.native": [], // require of a .node file, process.dlopen
});

/** Every refusal decide() can answer, with what it means. */
export const REFUSALS = Object.freeze({
  "request.unknown": "the request is not one this decision knows",
  "window.limit": "the app has as many windows open as its capabilities allow",
  "window.outside": "a window may load only the app's own files",
  "window.remote": "a window may not load a remote page",
  "file.not-granted": "the app's capabilities do not include this kind of file access",
  "file.not-picked": "the file was not picked by the person in a dialog",
  "file.read-only": "the app's own files are mounted read-only from the store",
  "network.not-granted": "the origin is not in the app's network capabilities",
  "external.not-granted": "the origin is not in the app's external capabilities",
  "unsupported.sync-ipc": "ipcRenderer.sendSync would block the page; a browser cannot",
  "unsupported.protocol": "a custom protocol needs the browser's network stack",
  "unsupported.auto-updater": "an app here is a κ-label in the store; it updates by a new label, not by itself",
  "unsupported.tray": "a browser has no system tray",
  "unsupported.global-shortcut": "a page hears keys only while it has focus",
  "unsupported.native-menu": "a browser has no native application menu",
  "unsupported.native-addon": "a native addon (.node) is machine code for a native Node; nothing native runs here",
});

/** What an app with no `hologram` block may do: open windows on its own files, and nothing else. */
export const DEFAULT_CAPABILITIES = Object.freeze({ windows: 8, files: Object.freeze([]), network: Object.freeze([]), external: Object.freeze([]) });

const FILE_ACTS = new Set(["open", "save"]);
const origins = (list) => (Array.isArray(list) ? list.map((o) => { try { return new URL(String(o)).origin; } catch { return null; } }).filter((o) => o && o !== "null") : []);

/** The capabilities of an app from its package.json (parsed): its `hologram` block over the defaults, every value checked. */
export function capabilitiesOf(pkg) {
  const block = pkg && typeof pkg.hologram === "object" && pkg.hologram !== null ? pkg.hologram : {};
  const windows = Number.isInteger(block.windows) && block.windows >= 0 && block.windows <= 64 ? block.windows : DEFAULT_CAPABILITIES.windows;
  const files = Array.isArray(block.files) ? [...new Set(block.files.filter((f) => FILE_ACTS.has(f)))].sort() : [];
  return Object.freeze({ windows, files: Object.freeze(files), network: Object.freeze(origins(block.network)), external: Object.freeze(origins(block.external)) });
}

/** Whether `url` is on one of `list` (origins). */
export const listed = (url, list) => { try { return list.includes(new URL(String(url)).origin); } catch { return false; } };

const UNSUPPORTED = Object.freeze({ "ipc.sync": "unsupported.sync-ipc", "protocol.custom": "unsupported.protocol", "updater.auto": "unsupported.auto-updater", tray: "unsupported.tray", "shortcut.global": "unsupported.global-shortcut", "menu.native": "unsupported.native-menu", "addon.native": "unsupported.native-addon" });

const allow = Object.freeze({ allow: true });
const refuse = (refusal) => Object.freeze({ allow: false, refusal });

/**
 * The decision. `request` is { kind, ...facts } (REQUESTS), `capabilities` as capabilitiesOf gives them. Pure: the same
 * request and capabilities always give the same answer.
 */
export function decide(request, capabilities) {
  const kind = request?.kind;
  if (typeof kind !== "string" || !Object.hasOwn(REQUESTS, kind)) return refuse("request.unknown");
  if (Object.hasOwn(UNSUPPORTED, kind)) return refuse(UNSUPPORTED[kind]);
  const caps = capabilities ?? DEFAULT_CAPABILITIES;
  switch (kind) {
    case "window.open": return Number.isInteger(request.open) && request.open < caps.windows ? allow : refuse("window.limit");
    case "window.load": return request.target === "app" ? allow : request.target === "remote" ? refuse("window.remote") : refuse("window.outside");
    case "file.open": return caps.files.includes("open") ? allow : refuse("file.not-granted");
    case "file.save": return caps.files.includes("save") ? allow : refuse("file.not-granted");
    case "file.write": return !caps.files.includes("save") ? refuse("file.not-granted") : request.granted === true ? allow : refuse("file.not-picked");
    case "file.app": return refuse("file.read-only");
    case "network.fetch": return request.listed === true ? allow : refuse("network.not-granted");
    case "external.open": return request.listed === true ? allow : refuse("external.not-granted");
    default: return refuse("request.unknown");
  }
}

/** The request as one kernel request line: its kind, then each fact in REQUESTS order ("?" for one not given). */
export function lineOf(request) {
  const facts = REQUESTS[request?.kind];
  if (!facts) return "?";
  return [request.kind, ...facts.map((name) => { const v = request[name]; return typeof v === "boolean" ? (v ? "yes" : "no") : Number.isInteger(v) ? String(v) : typeof v === "string" && /^[a-z]+$/.test(v) ? v : "?"; })].join(" ");
}

/** An Error carrying a refusal, as the shim throws and rejects with: code ERR_HOLOSPACE_REFUSED, `refusal` its name. */
export function refusalError(refusal, what = "") {
  return Object.assign(new Error(`${what ? `${what}: ` : ""}refused (${refusal}): ${REFUSALS[refusal] ?? "refused"}`), { code: "ERR_HOLOSPACE_REFUSED", refusal });
}
