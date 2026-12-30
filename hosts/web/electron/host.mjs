// Electron apps in a tab, the tab's side: the launcher. An app is content in the store, named by one κ (BLAKE3)
// label: a folder (a workspace manifest, workspace-store.mjs) or a packed .asar. It is mounted read-only at /app of a
// container of its own, Electron's `electron` module (main.cjs) is put at /node_modules/electron, and the app's
// package.json `main` runs on holonode (node-host.mjs) in a worker. Each BrowserWindow is a sandboxed frame
// (window.html) in Hologram's window manager (wm.mjs's openView), and every request the app makes, from its main
// process or a window, is answered here after decide.mjs's decide(grant, picks, windows open, request): the app's `hologram` block
// is its whole authority. Nothing native runs and nothing leaves the browser.
//
// The container's tree is the app's world. The app's own files are a read-only mount: a write to them never reaches
// the tree (EROFS, as a read-only file system answers). What leaves the tree is decided: a write under /files is
// fsWrite of the person's path, allowed under the app's declared roots or for a path the person picked in a dialog
// this run (the picks, an input of the decision). Identical bytes (the same κ) are no change and ask nothing.
import { APIS, appAnswers, decisionOf, grantOf, MINIMAL_GRANT, originOf, REASONS, refusalError, SELF } from "./decide.mjs";
import { createVfs, normalize } from "../vfs.mjs";
import { kappa } from "../hash.mjs";

/** The Electron API version the shim follows: what process.versions.electron says. */
export const ELECTRON_VERSION = "45.5.0";
const APP = "/app";
const FILES = "/files";
const enc = new TextEncoder();
const dec = new TextDecoder();
const failure = (code, message) => Object.assign(new Error(message), { code });

// ---- Mounting an app from the store ----

/** The files of a packed .asar (Electron's archive): Map(path in the archive -> bytes). Unpacked entries are refused. */
export function readAsar(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (bytes.length < 16 || view.getUint32(0, true) !== 4) throw failure("electron.asar", "not an asar archive (its header pickle is missing)");
  const headerSize = view.getUint32(4, true);
  const length = view.getUint32(12, true);
  const header = JSON.parse(dec.decode(bytes.subarray(16, 16 + length)));
  const base = 8 + headerSize;
  const out = new Map();
  const walk = (node, at) => {
    for (const [name, entry] of Object.entries(node.files ?? {})) {
      const path = `${at}/${name}`;
      if (entry.files) { walk(entry, path); continue; }
      if (entry.link) continue;
      if (entry.unpacked) throw failure("electron.asar", `${path} is unpacked beside the archive (app.asar.unpacked), which is not in the store`);
      const offset = Number(entry.offset);
      out.set(path, bytes.slice(base + offset, base + offset + entry.size));
    }
  };
  walk(header, "");
  return out;
}

/** Packs `files` (Map or { path: bytes|text }) as an .asar, as Electron's asar tool lays it out. */
export function writeAsar(files) {
  const entries = [...(files instanceof Map ? files : Object.entries(files))].map(([p, b]) => [normalize(p), typeof b === "string" ? enc.encode(b) : b]).sort(([a], [b]) => (a < b ? -1 : 1));
  const root = { files: {} };
  let offset = 0;
  for (const [path, bytes] of entries) {
    const parts = path.split("/").filter(Boolean);
    let node = root;
    for (const part of parts.slice(0, -1)) node = (node.files[part] ??= { files: {} });
    node.files[parts.at(-1)] = { size: bytes.length, offset: String(offset) };
    offset += bytes.length;
  }
  const json = enc.encode(JSON.stringify(root));
  const padded = (json.length + 3) & ~3;
  const headerSize = 8 + padded;
  const out = new Uint8Array(8 + headerSize + offset);
  const view = new DataView(out.buffer);
  view.setUint32(0, 4, true); view.setUint32(4, headerSize, true); view.setUint32(8, 4 + padded, true); view.setUint32(12, json.length, true);
  out.set(json, 16);
  let at = 8 + headerSize;
  for (const [, bytes] of entries) { out.set(bytes, at); at += bytes.length; }
  return out;
}

/**
 * The app's files, from `store` (store.mjs's) by `label`: a workspace manifest (a folder) or a packed .asar. Each
 * file of a folder is its own blob, held to its κ by the store as it is read. Gives Map(path in the app -> bytes).
 */
export async function mountApp(store, label) {
  const bytes = await store.getBlob(label);
  if (bytes === null) throw failure("electron.mount", `${label} is not in the store`);
  if (bytes.length >= 16 && new DataView(bytes.buffer, bytes.byteOffset).getUint32(0, true) === 4) return readAsar(bytes);
  let manifest;
  try { manifest = JSON.parse(dec.decode(bytes)); } catch { throw failure("electron.mount", `${label} is neither an asar archive nor a folder's manifest`); }
  if (!Array.isArray(manifest?.layers)) throw failure("electron.mount", `${label} is not a folder's manifest`);
  const out = new Map();
  await Promise.all(manifest.layers.map(async (layer) => {
    const path = layer.annotations?.["org.opencontainers.image.title"];
    if (typeof path !== "string" || layer.mediaType?.endsWith(".folder.v1")) return;
    const body = await store.getBlob(layer.digest);
    if (body === null) throw failure("electron.mount", `${path} (${layer.digest}) is not in the store`);
    out.set(normalize(path), body);
  }));
  return out;
}

/** Puts `files` (Map or { path: bytes|text }) in `store` as a folder: each file a blob by κ, then its manifest. Gives the manifest's label. */
export async function storeApp(store, files) {
  const layers = [];
  for (const [p, b] of files instanceof Map ? files : Object.entries(files)) {
    const bytes = typeof b === "string" ? enc.encode(b) : b;
    const { label } = await store.putBlob(bytes);
    layers.push({ mediaType: "application/vnd.holospace.file.v1", digest: label, size: bytes.length, annotations: { "org.opencontainers.image.title": normalize(p) } });
  }
  layers.sort((a, b) => (a.annotations["org.opencontainers.image.title"] < b.annotations["org.opencontainers.image.title"] ? -1 : 1));
  const config = await store.putBlob(enc.encode("{}"));
  const manifest = { schemaVersion: 2, mediaType: "application/vnd.oci.image.manifest.v1+json", artifactType: "application/vnd.holospace.workspace.v1", config: { mediaType: "application/vnd.holospace.config.v1+json", digest: config.label, size: 2 }, layers };
  return (await store.putBlob(enc.encode(JSON.stringify(manifest)))).label;
}

// ---- The person's file picker ----

function* walkFiles(fs, dir = "/") {
  for (const name of fs.readdir(dir).sort()) {
    const path = `${dir === "/" ? "" : dir}/${name}`;
    if (fs.lstat(path).isDirectory()) yield* walkFiles(fs, path); else yield path;
  }
}

/**
 * Hologram's file picker over the person's files (`files`, a vfs fs): a dialog listing them, a name field for a save.
 * `open(options)` gives the picked paths or null; `save(options)` a path or null. Shown in `parent` (default body).
 */
export function filePicker(files, { parent = () => document.body } = {}) {
  const show = (title, { save = false, defaultPath = "", filters = [] } = {}) => new Promise((done) => {
    const exts = filters.flatMap((f) => f.extensions ?? []).filter((e) => e !== "*");
    const dialog = document.createElement("dialog");
    dialog.className = "electron-picker";
    dialog.setAttribute("aria-label", title);
    const heading = Object.assign(document.createElement("h2"), { textContent: title });
    const list = Object.assign(document.createElement("ul"), { role: "listbox" });
    const name = Object.assign(document.createElement("input"), { type: "text", name: "path", value: defaultPath ? normalize(defaultPath.replace(/^.*[\\/]/, "")) : "" });
    name.setAttribute("aria-label", "File name");
    const finish = (value) => { dialog.close(); dialog.remove(); done(value); };
    for (const path of walkFiles(files)) {
      if (!save && exts.length && !exts.some((e) => path.endsWith(`.${e}`))) continue;
      const item = Object.assign(document.createElement("li"), { role: "option", textContent: path, tabIndex: 0 });
      item.addEventListener("click", () => { if (save) name.value = path; else finish([path]); });
      list.append(item);
    }
    const ok = Object.assign(document.createElement("button"), { type: "button", textContent: save ? "Save" : "Cancel" });
    ok.addEventListener("click", () => finish(save && name.value ? normalize(name.value) : null));
    const cancel = Object.assign(document.createElement("button"), { type: "button", textContent: "Cancel" });
    cancel.addEventListener("click", () => finish(null));
    dialog.append(heading, list, ...(save ? [name, ok, cancel] : [cancel]));
    dialog.addEventListener("cancel", () => finish(null));
    parent().append(dialog);
    dialog.showModal();
  });
  return { open: (options) => show(options?.title ?? "Open", options), save: (options) => show(options?.title ?? "Save", { ...options, save: true }) };
}

// ---- The launcher ----

/** The engine the windows run on, as process.versions.chrome reports it: Chrome's version in Chromium, else its own name and version. */
function engine() {
  const ua = typeof navigator === "object" ? navigator.userAgent : "";
  const chrome = /Chrome\/([\d.]+)/.exec(ua);
  if (chrome) return chrome[1];
  const other = /(Firefox|Version)\/([\d.]+)/.exec(ua);
  return other ? `${other[1] === "Version" ? "WebKit" : other[1]} ${other[2]}` : "unknown";
}

/**
 * Starts the app `label` in `store` (or `files`, a Map or { path: bytes|text }, for an app not yet stored).
 * `windows` is the window manager (wm.mjs's startWindows) or null, with `container` the element windows go in then.
 * `userFiles` is the person's files (a vfs fs), `picker` the dialogs over them (filePicker's by default),
 * `openExternal(url)` and `fetch(url, init)` the network once decided. `table` is the runtime kernel's resolve answers
 * (resolve.mjs's decisionTable); without it the shell's pinned kernels are opened. `onOutput(fd, text)` hears the main
 * process, `onRefusal({ kind, refusal, what, line })` each refusal. `preview` ({ zones }, as @holospace/api takes it)
 * puts each window on a preview origin of the app's own, its files served by κ (previewWindows); without it a window is a
 * sandboxed frame (window.html) that is sent the app's files.
 * Gives { exit, grant, refusals, windows(), vfs, kill() }.
 */
export async function launchElectron({ store = null, label = null, files = null, windows = null, container = null, userFiles = createVfs().fs, picker = null, openExternal = (url) => globalThis.open?.(url, "_blank", "noopener"), fetch: doFetch = (url, init) => globalThis.fetch(url, init), table = null, answers = null, preview = null, onOutput = () => {}, onRefusal = () => {}, windowPage = new URL("./window.html", import.meta.url) }) {
  const appFiles = files ? new Map([...(files instanceof Map ? files : Object.entries(files))].map(([p, b]) => [normalize(p), typeof b === "string" ? enc.encode(b) : b])) : await mountApp(store, label);
  const pkgBytes = appFiles.get("/package.json");
  if (!pkgBytes) throw failure("electron.app", "the app has no package.json");
  const pkg = JSON.parse(dec.decode(pkgBytes));
  const grant = grantOf(pkg);
  // The decision: the runtime kernel's proved words, their answers gathered once (decide.mjs's decisionOf).
  const decide = decisionOf(answers ?? (await pinnedAnswers()));
  // The paths the person picked in a dialog this run: an input of the decision, as the `app` word takes them.
  const picks = [];
  const minimal = grant === MINIMAL_GRANT;
  const refusals = [];
  const note = (r) => { refusals.push(r); onRefusal(r); };
  const open = new Map(); // win -> { id, frame, port, queue, ready, options, el, loadedWaiters }
  const ask = (request, what = request.kind, windowsOpen = open.size) => {
    const answer = decide(grant, picks, windowsOpen, request);
    if (!answer.allow) note({ kind: request.kind, refusal: answer.reason, what, line: answer.line });
    return answer;
  };
  const demand = (request, what, windowsOpen) => { const answer = ask(request, what, windowsOpen); if (!answer.allow) throw refusalError(answer.reason, what); };

  // The container: the app read-only at /app, Electron's module beside it, the person's picked files under /files.
  const vfs = createVfs();
  for (const [path, bytes] of appFiles) { vfs.fs.mkdir(`${APP}${path}`.replace(/\/[^/]*$/, ""), { recursive: true }); vfs.fs.writeFile(`${APP}${path}`, bytes); }
  const shim = await shimSource();
  vfs.fs.mkdir("/node_modules/electron", { recursive: true });
  vfs.fs.writeFile("/node_modules/electron/package.json", JSON.stringify({ name: "electron", version: ELECTRON_VERSION, main: "index.js" }));
  vfs.fs.writeFile("/node_modules/electron/index.js", shim);
  vfs.fs.mkdir(FILES, { recursive: true });
  vfs.fs.mkdir("/tmp", { recursive: true });
  vfs.fs.mkdir("/home/user", { recursive: true });

  // The κ of each file under /files as the person's files last had it: the app writing back those bytes is no change.
  const given = new Map();
  const userPathOf = (path) => (path.startsWith(`${FILES}/`) ? path.slice(FILES.length) : null);
  const guard = (path, state) => {
    if (path === APP || path.startsWith(`${APP}/`) || path === "/node_modules/electron" || path.startsWith("/node_modules/electron/")) {
      note({ kind: "mount", refusal: "EROFS", what: `write ${path}`, line: "" });
      return "EROFS";
    }
    const user = userPathOf(path);
    if (user === null || state?.type !== "file") return null;
    if (given.get(path) === kappa(state.data)) return null;
    const answer = ask({ kind: "fsWrite", path: user }, `write ${user}`);
    if (!answer.allow) return answer.reason;
    given.set(path, kappa(state.data));
    userFiles.mkdir(user.replace(/\/[^/]*$/, "") || "/", { recursive: true });
    userFiles.writeFile(user, state.data);
    return null;
  };

  const versions = { electron: ELECTRON_VERSION, chrome: engine(), node: "22.21.0" };
  // decide's answer for each feature a browser cannot give, handed to the process and the windows before they run.
  const unsupported = Object.fromEntries(Object.keys(APIS).map((api) => [api, decide(grant, [], 0, { kind: "notSupported", api }).reason]));
  const { port1: hostPort, port2: processPort } = new MessageChannel();
  const { spawnNode } = await import("../node-host.mjs");
  table ??= await pinnedTable();
  const main = normalize(pkg.main ?? "index.js", APP);
  let originHost = null;
  if (typeof document !== "undefined") {
    if (!preview?.zones?.length) throw failure("preview.zone", "This project needs a preview zone, and none is available.");
    const { createPreviewHost } = await import("../preview-host.mjs");
    originHost = createPreviewHost({ zones: preview.zones, id: String(label ?? "app").replace(/[^a-z0-9]/gi, "").slice(0, 20) || "app", fetchPort: async () => new Response("not found", { status: 404 }) });
  }
  const proc = await spawnNode({
    vfs, argv: [main], env: { HOME: "/home/user", NODE_ENV: "production" }, cwd: APP, root: "/", table,
    channel: { port: processPort, data: { appPath: APP, versions, refusals: REASONS, unsupported } },
    guard, nativeAddon: unsupported.nativeAddon, onOutput, originHost,
  });
  proc.output.pipeTo(new WritableStream()).catch(() => {});

  // ---- Windows ----
  const rendererText = await fileText("renderer.js");
  const windowConfig = { versions, platform: "linux", refusals: REASONS, unsupported };
  const preloadOf = (path) => { if (!path) return null; try { return { path, source: vfs.fs.readFile(path, "utf8") }; } catch { return null; } };
  // The preload as Electron runs it: a function of require, process, module and the rest, given what the host said.
  const wrapPreload = ({ path, source }) => `(function(){const run=window[Symbol.for("holospace.preload")];run(${JSON.stringify({ ...windowConfig, path })},function(require,process,module,exports,__filename,__dirname,global){\n${source}\n});})();\n//# sourceURL=${path}`;
  // With a preview zone: one origin for the app, every path of it answered from the app's κ-mounted files.
  const served = preview?.zones && preview.windows !== false ? await previewWindows({ zones: preview.zones, serve: (path) => serveApp(path) }) : null;
  const serveApp = (path) => {
    const url = new URL(path, "http://app");
    if (url.pathname === "/__electron/renderer.js") return reply(rendererText, "text/javascript");
    if (url.pathname === "/__electron/preload.js") {
      const w = open.get(Number(url.searchParams.get("win")));
      const preload = w && preloadOf(w.options.preload);
      return reply(preload ? wrapPreload(preload) : "", "text/javascript");
    }
    const file = decodeURIComponent(url.pathname);
    const bytes = appFiles.get(file === "/" ? "/index.html" : file);
    if (!bytes) return new Response("not found", { status: 404, headers: { "content-type": "text/plain" } });
    const type = typeOfPath(file);
    if (type !== "text/html") return reply(bytes, type);
    // The renderer first, from the app's own origin, so the app's own policy admits it; the renderer writes the preload.
    const html = dec.decode(bytes);
    const at = html.search(/<head\b[^>]*>/i);
    const tag = '<script src="/__electron/renderer.js"></script>';
    return reply(at >= 0 ? html.slice(0, html.indexOf(">", at) + 1) + tag + html.slice(html.indexOf(">", at) + 1) : tag + html, "text/html; charset=utf-8");
  };
  let launched = (launchElectron.count = (launchElectron.count ?? 0) + 1);
  const toMain = (message) => { try { hostPort.postMessage(message); } catch { /* ended */ } };
  const toWindow = (w, message) => { if (w.port && w.ready) w.port.postMessage(message); else w.queue.push(message); };
  const closeWindow = (win, fromMain) => {
    const w = open.get(win);
    if (!w) return;
    open.delete(win);
    removeEventListener("message", w.hello);
    w.port?.close();
    if (windows) windows.close(w.id); else w.el.remove();
    if (!fromMain) toMain({ window: { win, event: "closed" } });
  };
  const createWindow = (win, options) => {
    const answer = ask({ kind: "windowOpen", origin: SELF }, "new BrowserWindow");
    if (!answer.allow) throw refusalError(answer.reason, "new BrowserWindow");
    const frame = document.createElement("iframe");
    // A preview origin is the app's own, never the shell's: the frame may be same-origin with it. A sandboxed frame
    // (no zone named) has scripts only.
    frame.setAttribute("sandbox", served ? "allow-scripts allow-same-origin allow-forms allow-modals allow-downloads" : "allow-scripts");
    frame.setAttribute("title", options.title);
    frame.name = `electron-window-${win}`;
    frame.className = "electron-window";
    Object.assign(frame.style, { border: "0", width: "100%", height: "100%", display: "block", background: options.backgroundColor ?? "#fff" });
    // An app on the minimal grant says so on each window, so a person sees the authority it runs with.
    let body = frame;
    if (minimal) {
      body = document.createElement("div");
      Object.assign(body.style, { display: "flex", flexDirection: "column", width: "100%", height: "100%" });
      const note = Object.assign(document.createElement("div"), { className: "electron-grant", textContent: "Minimal grant: its own windows; no files, network, dialogs or links out" });
      Object.assign(note.style, { font: "12px system-ui, sans-serif", padding: "3px 8px", background: "#f3f3f3", color: "#444", borderBottom: "1px solid #ddd" });
      Object.assign(frame.style, { flex: "1", height: "auto", minHeight: "0" });
      body.append(note, frame);
    }
    const w = { id: `electron:${launched}:${win}`, frame, port: null, queue: [], ready: false, options, el: body, loadedWaiters: [], title: options.title, drives: new Map() };
    open.set(win, w);
    // Each page the frame loads says hello, and is given a port of its own: a page reloaded starts afresh, as in Electron.
    w.hello = (event) => {
      if (event.source !== frame.contentWindow || event.data?.holospaceElectronWindow !== 1) return;
      const { port1, port2 } = new MessageChannel();
      w.port?.close();
      w.port = port1;
      port1.onmessage = (e) => fromWindow(win, e.data);
      if (served) frame.contentWindow.postMessage({ holospaceElectron: 1 }, served.origin, [port2]);
      else frame.contentWindow.postMessage({ holospaceElectron: 1, renderer: rendererText }, "*", [port2]);
      w.ready = true;
      for (const m of w.queue.splice(0)) port1.postMessage(m);
    };
    addEventListener("message", w.hello);
    if (!served) frame.src = String(windowPage);
    if (windows) windows.openView({ id: w.id, title: options.title, body, size: { w: options.width, h: options.height + 34 }, onClose: () => { if (open.has(win)) { removeEventListener("message", w.hello); open.delete(win); toMain({ window: { win, event: "closed" } }); } } });
    else { const holder = container ?? document.body; Object.assign(frame.style, { width: `${options.width}px`, height: `${options.height}px` }); holder.append(body); }
    if (options.show === false) frame.style.visibility = "hidden";
  };
  function fromWindow(win, message) {
    const w = open.get(win);
    if (!w) return;
    if (message.send) { if (ask({ kind: "ipc", channel: message.send.channel }, `ipcRenderer.send('${message.send.channel}')`).allow) toMain({ ipc: { win, channel: message.send.channel, args: message.send.args } }); }
    else if (message.invoke) {
      const { id, channel, args } = message.invoke;
      const answer = ask({ kind: "ipc", channel }, `ipcRenderer.invoke('${channel}')`);
      if (answer.allow) toMain({ invoke: { win, id, channel, args } });
      else { const e = refusalError(answer.reason, `ipcRenderer.invoke('${channel}')`); toWindow(w, { answer: { id, error: { message: e.message, code: e.code, refusal: e.refusal } } }); }
    }
    else if (message.loaded) {
      if (!w.options.titleGiven && message.loaded.title) { w.title = message.loaded.title; windows?.retitle(w.id, message.loaded.title); toMain({ window: { win, event: "page-title-updated", value: message.loaded.title } }); }
      toMain({ window: { win, event: "did-finish-load" } });
      for (const done of w.loadedWaiters.splice(0)) done();
    } else if (message.focus) toMain({ window: { win, event: "focus" } });
    else if (message.driven) { const d = w.drives.get(message.driven.id); w.drives.delete(message.driven.id); if (message.driven.error) d?.reject(Object.assign(new Error(message.driven.error), { code: "electron.drive" })); else d?.resolve(message.driven); }
    else if (message.refused) note({ kind: "notSupported", refusal: message.refused.refusal, what: message.refused.what, line: `appapi ${message.refused.api}` });
  }
  // Every file of the app, sent once per window; the same bytes are the same κ, made a blob once in the window.
  const filesUnder = () => Object.fromEntries([...appFiles].map(([p, b]) => [`${APP}${p}`, b]));

  const ops = {
    "window.create": ({ win, options }) => { createWindow(win, { ...options, titleGiven: options.title !== (pkg.productName ?? pkg.name ?? "Electron") }); return true; },
    "window.load": async ({ win, file, url }) => {
      const w = open.get(win);
      if (!w) throw failure("electron.window", "the window is closed");
      // This window is already counted among those open: what it loads is asked with the others.
      if (url !== undefined) {
        demand({ kind: "windowOpen", origin: originOf(url) ?? String(url) }, `loadURL ${url}`, open.size - 1);
        throw Object.assign(new Error(`loadURL ${url}: a window here frames only the app's own files; a remote page cannot be framed in a tab`), { code: "ERR_HOLOSPACE_REMOTE_WINDOW" });
      }
      const at = normalize(file);
      demand({ kind: "windowOpen", origin: at.startsWith(`${APP}/`) && appFiles.has(at.slice(APP.length)) ? SELF : `file://${at}` }, `loadFile ${at}`, open.size - 1);
      const loaded = new Promise((done) => w.loadedWaiters.push(done));
      if (served) { w.ready = false; w.frame.src = `${served.origin}${encodeURI(at.slice(APP.length))}`; }
      else {
        const preload = preloadOf(w.options.preload);
        toWindow(w, { load: { file: at, html: dec.decode(appFiles.get(at.slice(APP.length))), files: filesUnder(), preload: preload && { path: preload.path, wrapped: wrapPreload(preload) }, ...windowConfig } });
      }
      await loaded;
      return true;
    },
    "window.do": ({ win, act, value }) => {
      const w = open.get(win);
      if (!w) return false;
      if (act === "close") closeWindow(win, true);
      else if (act === "title") { w.title = value; windows?.retitle(w.id, value); }
      else if (act === "show") { w.frame.style.visibility = ""; windows?.openView({ id: w.id }); }
      else if (act === "hide") w.frame.style.visibility = "hidden";
      else if (act === "focus") windows?.openView({ id: w.id });
      else if (act === "maximize") windows?.toggleMax(w.id);
      else if (act === "minimize") windows?.minimise(w.id);
      return true;
    },
    "window.send": ({ win, channel, args }) => { const w = open.get(win); if (w && ask({ kind: "ipc", channel }, `webContents.send('${channel}')`).allow) toWindow(w, { ipc: { channel, args } }); },
    "ipc.answer": ({ win, id, value, error }) => {
      const agent = agentInvokes.get(id);
      if (agent) { agentInvokes.delete(id); if (error) agent.reject(Object.assign(new Error(error.message), { code: error.code, refusal: error.refusal })); else agent.resolve(value); return; }
      const w = open.get(win); if (w) toWindow(w, { answer: { id, value, error } });
    },
    "dialog.open": async ({ options }) => {
      demand({ kind: "dialogOpen" }, "dialog.showOpenDialog");
      const chosen = await (picker ?? (picker = filePicker(userFiles))).open(options);
      if (!chosen?.length) return { canceled: true, filePaths: [], files: [] };
      const out = chosen.map((user) => {
        // The person's pick is the grant: the path joins this run's roots, then is read as any root's file is.
        picks.push(normalize(user));
        demand({ kind: "fsRead", path: normalize(user) }, `read ${user}`);
        const bytes = userFiles.readFile(user);
        const path = `${FILES}${normalize(user)}`;
        given.set(path, kappa(bytes));
        return { path, bytes };
      });
      return { canceled: false, filePaths: out.map((f) => f.path), files: out };
    },
    "dialog.save": async ({ options }) => {
      demand({ kind: "dialogSave" }, "dialog.showSaveDialog");
      const user = await (picker ?? (picker = filePicker(userFiles))).save(options);
      if (!user) return { canceled: true, filePath: undefined };
      picks.push(normalize(user));
      return { canceled: false, filePath: `${FILES}${normalize(user)}` };
    },
    "external.open": ({ url }) => { demand({ kind: "shellOpenExternal", url }, `shell.openExternal ${url}`); openExternal(url); },
    "net.fetch": async ({ url, init }) => {
      demand({ kind: "netFetch", origin: originOf(url) ?? String(url) }, `net.fetch ${url}`);
      const response = await doFetch(url, init);
      return { status: response.status, statusText: response.statusText, headers: Object.fromEntries(response.headers), body: new Uint8Array(await response.arrayBuffer()) };
    },
    "app.quit": () => { quitSeen(); return true; },
  };
  hostPort.onmessage = async (event) => {
    const message = event.data;
    if (message.refused) { note({ kind: "notSupported", refusal: message.refused.refusal, what: message.refused.what, line: `appapi ${message.refused.api}` }); return; }
    const c = message.call;
    if (!c) return;
    try {
      const op = ops[c.op] ?? (() => { throw failure("electron.op", `${c.op} is not something the host does`); });
      const value = await op(c.args);
      if (c.id) toMain({ reply: c.id, value });
    } catch (error) {
      if (c.id) toMain({ reply: c.id, error: { message: String(error?.message ?? error), code: error?.code, refusal: error?.refusal } });
    }
  };
  // The channel is in order and the process's exit is not on it: what the app said before quitting is heard first.
  let quitSeen;
  const quitHeard = new Promise((done) => { quitSeen = done; });
  const exit = proc.exit.then((code) => Promise.race([quitHeard, new Promise((done) => setTimeout(done, 100))]).then(() => code)).then((code) => { for (const win of [...open.keys()]) closeWindow(win, true); hostPort.close(); served?.close(); return code; });
  // ---- The same app, driven by an agent (agent-apps.mjs): every act goes where a person's or a renderer's would, and
  // through the same decide(). A snapshot is named by the κ of its text; an act names the snapshot it was read from,
  // and one read from a window that has changed since is refused (snapshot.stale).
  const agentInvokes = new Map();
  let agentCalls = 0;
  const windowOf = (win) => open.get(win) ?? (() => { throw failure("electron.window", `window ${win} is not open`); })();
  const drive = (win, op, args = {}) => {
    const w = windowOf(win);
    const id = (agentCalls += 1);
    const answer = new Promise((resolve, reject) => w.drives.set(id, { resolve, reject }));
    toWindow(w, { drive: { id, op, ...args } });
    return answer;
  };
  const snapshot = async (win) => { const { yaml } = await drive(win, "snapshot"); return { label: kappa(enc.encode(yaml)), text: yaml }; };
  const act = async (win, label, ref, op, args) => {
    const now = await snapshot(win);
    if (now.label !== label) throw Object.assign(new Error(`the window changed since snapshot ${label}; it is ${now.label} now`), { code: "snapshot.stale", current: now.label });
    await drive(win, op, { ref, ...args });
    return snapshot(win);
  };
  const agent = {
    /** As a renderer sends: decided as ipc(channel); an invoke gives the handler's answer. */
    async ipc({ win, channel, args = [], invoke = false }) {
      windowOf(win);
      demand({ kind: "ipc", channel: String(channel) }, `agent ipc '${channel}'`);
      if (!invoke) { toMain({ ipc: { win, channel: String(channel), args } }); return undefined; }
      const id = `agent-${(agentCalls += 1)}`;
      const answer = new Promise((resolve, reject) => agentInvokes.set(id, { resolve, reject }));
      toMain({ invoke: { win, id, channel: String(channel), args } });
      return answer;
    },
    snapshot,
    click: (win, label, ref) => act(win, label, ref, "click"),
    type: (win, label, ref, text) => act(win, label, ref, "type", { text: String(text) }),
  };
  return {
    exit, grant, minimal, refusals, vfs, label, ...agent,
    windows: () => [...open.entries()].map(([win, w]) => ({ win, id: w.id, title: w.title, app: label, frame: w.frame })),
    kill: () => proc.kill(),
  };
}

const TEXTS = new Map();
/** A file of this folder as text (main.cjs, renderer.js), fetched once (or read from disk under Node). */
function fileText(name) {
  if (!TEXTS.has(name)) {
    const pending = (async () => {
      const url = new URL(`./${name}`, import.meta.url);
      if (url.protocol === "file:") { const { readFile } = await import(/* @vite-ignore */ "node:fs/promises"); return readFile(url, "utf8"); }
      const response = await fetch(url);
      if (!response.ok) throw failure("electron.shim", `${name}: HTTP ${response.status}`);
      return response.text();
    })();
    TEXTS.set(name, pending);
    pending.catch(() => TEXTS.delete(name));
  }
  return TEXTS.get(name);
}
const shimSource = () => fileText("main.cjs");

const TYPES = { ".js": "text/javascript", ".mjs": "text/javascript", ".cjs": "text/javascript", ".css": "text/css", ".html": "text/html", ".htm": "text/html", ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".gif": "image/gif", ".webp": "image/webp", ".ico": "image/x-icon", ".woff": "font/woff", ".woff2": "font/woff2", ".ttf": "font/ttf", ".wasm": "application/wasm", ".wav": "audio/wav", ".mp3": "audio/mpeg", ".mp4": "video/mp4", ".txt": "text/plain", ".md": "text/markdown" };
const typeOfPath = (path) => TYPES[(/\.[^./]+$/.exec(path) ?? [""])[0].toLowerCase()] ?? "application/octet-stream";
// What a renderer may reach beside its own origin: nothing. Sent with every answer and enforced with the app's own
// policy (a browser applies both), so a window's network goes through its main process, which goes through decide.
const WINDOW_POLICY = "connect-src 'self'; frame-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'";
const reply = (body, type) => new Response(body, { status: 200, headers: { "content-type": type, "content-security-policy": WINDOW_POLICY, "cache-control": "no-store" } });

let previewPorts = 0;
/**
 * One preview origin for one app (preview-host.mjs, holospace-preview/1): each request of its pages answered by
 * `serve(path)`. Gives { origin, close }.
 */
async function previewWindows({ zones, serve }) {
  const { createPreviewHost } = await import("../preview-host.mjs");
  const port = 40000 + (previewPorts += 1);
  const host = createPreviewHost({ zones, fetchPort: async (_port, path) => serve(path) });
  const origin = new URL(await host.open(port)).origin;
  return { origin, close: () => host.close(port) };
}

/** The runtime kernel's resolve answers, from the kernels the shell pins (api.mjs opens them). */
async function pinnedTable() {
  const kernels = await pinnedKernels();
  const { decisionTable } = await import("../resolve.mjs");
  return decisionTable((line) => kernels.resolve.decide(line), (line) => kernels.format.decide(line));
}

/** The app words' answers to every request (decide.mjs's appAnswers), from the kernels the shell pins. */
async function pinnedAnswers() {
  const kernels = await pinnedKernels();
  return appAnswers((word, line) => kernels[word].decide(line));
}

let KERNELS = null;
const pinnedKernels = () => (KERNELS ??= import("../api.mjs").then(({ openPinnedKernels }) => openPinnedKernels()).catch((error) => { KERNELS = null; throw error; }));
