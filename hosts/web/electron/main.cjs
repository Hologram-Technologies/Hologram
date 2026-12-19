// `require("electron")` in an app's main process, on holonode (node/runtime.mjs) in a worker of its own. The launcher
// (electron/host.mjs) puts this file at /node_modules/electron/index.js of the app's container, so the app's own
// `require("electron")` finds it as Node finds any package; the app's files are not changed.
//
// This module decides nothing. Every window, dialog, file that leaves the container and network request is asked of
// the host on its channel (spawnNode's `channel`), and the host asks decide.mjs. What is refused comes back as an
// Error with code ERR_HOLOSPACE_REFUSED and the refusal's name. The features a browser cannot give (Tray,
// globalShortcut, native menus, custom protocols, autoUpdater) throw the refusal decide.mjs gave for them, which the
// host hands over before the program runs (`refusals`): never a stand-in that seems to work.
"use strict";
const EventEmitter = require("events");
const path = require("path");
const fs = require("fs");

const host = globalThis[Symbol.for("holospace.channel")];
if (!host) throw Object.assign(new Error("electron: this process was not started by Hologram's Electron launcher, so it has no host to ask"), { code: "ERR_HOLOSPACE_NO_HOST" });
const port = host.port;
const given = host.data ?? {};
const REFUSALS = given.refusals ?? {};
const APP_PATH = given.appPath ?? "/app";

const refusedError = (refusal, what) => Object.assign(new Error(`${what}: refused (${refusal}): ${REFUSALS[refusal] ?? "refused"}`), { code: "ERR_HOLOSPACE_REFUSED", refusal });
/** Throws the refusal decide.mjs gave for an unsupported `api` (notSupported(api)), and tells the host it was asked. */
const unsupported = (api, what) => {
  const refusal = given.unsupported?.[api] ?? `notSupported(${api})`;
  port.postMessage({ refused: { api, what, refusal } });
  throw refusedError(refusal, what);
};

// ---- The channel: calls with replies, and what the host tells unasked ----
let nextCall = 0;
const calls = new Map();
const call = (op, args = {}) => new Promise((resolve, reject) => { const id = (nextCall += 1); calls.set(id, { resolve, reject }); port.postMessage({ call: { id, op, args } }); });
const fromWire = (error) => Object.assign(new Error(error.message), { code: error.code, ...(error.refusal ? { refusal: error.refusal } : {}) });
const toWire = (error) => ({ message: String(error?.message ?? error), code: error?.code, refusal: error?.refusal });

// The process lives while the app runs, as Electron's does: until app.quit() or the last window closes unheard.
// A handle the runtime counts (a timer) holds it; quitting lets go.
const hold = setInterval(() => {}, 2 ** 30);

// ---- app ----
const app = new EventEmitter();
let ready = false;
let quitting = false;
let readyResolve;
const readyPromise = new Promise((resolve) => { readyResolve = resolve; });
const pkg = (() => { try { return JSON.parse(fs.readFileSync(path.join(APP_PATH, "package.json"), "utf8")); } catch { return {}; } })();
let appName = pkg.productName ?? pkg.name ?? "Electron";
Object.assign(app, {
  whenReady: () => readyPromise,
  isReady: () => ready,
  getName: () => appName,
  setName: (name) => { appName = String(name); },
  get name() { return appName; },
  getVersion: () => pkg.version ?? "0.0.0",
  getAppPath: () => APP_PATH,
  getPath: (name) => {
    const at = { home: "/model/foundation/home/user", appData: "/model/foundation/home/user/.config", userData: `/model/foundation/home/user/.config/${appName}`, temp: "/tmp", exe: "/usr/local/bin/electron", desktop: "/model/foundation/home/user/Desktop", documents: "/model/foundation/home/user/Documents", downloads: "/model/foundation/home/user/Downloads", logs: `/model/foundation/home/user/.config/${appName}/logs` }[name];
    if (!at) throw Object.assign(new Error(`Failed to get '${name}' path`), { code: "ERR_INVALID_ARG_VALUE" });
    return at;
  },
  getLocale: () => (typeof navigator === "object" && navigator.language) || "en-US",
  isPackaged: false,
  requestSingleInstanceLock: () => unsupported("singleInstance", "app.requestSingleInstanceLock"),
  hasSingleInstanceLock: () => unsupported("singleInstance", "app.hasSingleInstanceLock"),
  quit: () => quit(0),
  exit: (code = 0) => { teardown(); port.postMessage({ call: { id: 0, op: "app.quit", args: { code } } }); process.exit(code); },
  focus: () => {},
});
function teardown() { quitting = true; clearInterval(hold); }
function quit(code) {
  if (quitting) return;
  const before = { defaultPrevented: false, preventDefault() { this.defaultPrevented = true; } };
  app.emit("before-quit", before);
  if (before.defaultPrevented) return;
  for (const win of [...windows.values()]) win.destroy();
  const will = { defaultPrevented: false, preventDefault() { this.defaultPrevented = true; } };
  app.emit("will-quit", will);
  if (will.defaultPrevented) return;
  app.emit("quit", {}, code);
  teardown();
  port.postMessage({ call: { id: 0, op: "app.quit", args: { code } } });
  process.exit(code);
}

// ---- windows ----
const windows = new Map(); // id -> BrowserWindow
let nextWindow = 0;
let focused = null;

class WebContents extends EventEmitter {
  constructor(win) { super(); this.id = win.id; this._win = win; this._url = ""; }
  send(channel, ...args) { if (!this._win.isDestroyed()) port.postMessage({ call: { id: 0, op: "window.send", args: { win: this.id, channel: String(channel), args } } }); }
  getURL() { return this._url; }
  getTitle() { return this._win.getTitle(); }
  isDestroyed() { return this._win.isDestroyed(); }
  isLoading() { return !this._loaded; }
  // Developer tools are the browser's own (its F12): said on stderr, not pretended.
  openDevTools() { process.stderr.write("electron: openDevTools: the browser's own developer tools are this window's (F12)\n"); }
  closeDevTools() {}
  isDevToolsOpened() { return false; }
  loadFile(file, options) { return this._win.loadFile(file, options); }
  loadURL(url, options) { return this._win.loadURL(url, options); }
  setWindowOpenHandler(handler) { this._openHandler = handler; }
}

class BrowserWindow extends EventEmitter {
  constructor(options = {}) {
    super();
    this.id = (nextWindow += 1);
    this._destroyed = false;
    this._title = options.title ?? appName;
    this._visible = options.show !== false;
    this.webContents = new WebContents(this);
    windows.set(this.id, this);
    const prefs = options.webPreferences ?? {};
    // What the window's page needs from its options; functions and objects of the main process stay here.
    const plain = { width: options.width ?? 800, height: options.height ?? 600, title: this._title, show: this._visible, preload: typeof prefs.preload === "string" ? path.resolve(APP_PATH, prefs.preload) : null, backgroundColor: options.backgroundColor ?? null };
    this._opened = call("window.create", { win: this.id, options: plain });
    // A window the decision refused is no window: it closes as it opens, and loading it rejects with the refusal.
    this._opened.catch((error) => { process.stderr.write(`electron: new BrowserWindow: ${error.message}\n`); this._closed(); });
  }
  static getAllWindows() { return [...windows.values()]; }
  static getFocusedWindow() { return focused && !focused.isDestroyed() ? focused : null; }
  static fromWebContents(contents) { return windows.get(contents?.id) ?? null; }
  static fromId(id) { return windows.get(id) ?? null; }
  async loadFile(file, { query, hash } = {}) {
    await this._opened;
    const at = path.resolve(APP_PATH, String(file));
    this.webContents._url = `file://${at}${query ? `?${new URLSearchParams(query)}` : ""}${hash ? `#${hash}` : ""}`;
    await call("window.load", { win: this.id, file: at });
  }
  async loadURL(url) {
    await this._opened;
    const u = String(url);
    if (u.startsWith("file://")) return this.loadFile(decodeURIComponent(new URL(u).pathname));
    this.webContents._url = u;
    await call("window.load", { win: this.id, url: u });
  }
  _do(act, value) { if (!this._destroyed) this._opened.then(() => call("window.do", { win: this.id, act, value })).catch(() => {}); }
  show() { this._visible = true; this._do("show"); }
  showInactive() { this.show(); }
  hide() { this._visible = false; this._do("hide"); }
  isVisible() { return this._visible && !this._destroyed; }
  focus() { this._do("focus"); }
  blur() {}
  isFocused() { return focused === this; }
  maximize() { this._do("maximize"); }
  unmaximize() { this._do("maximize"); }
  minimize() { this._do("minimize"); }
  restore() { this._do("focus"); }
  setTitle(title) { this._title = String(title); this._do("title", this._title); }
  getTitle() { return this._title; }
  setMenu() {}
  setMenuBarVisibility() {}
  removeMenu() {}
  isDestroyed() { return this._destroyed; }
  close() {
    if (this._destroyed) return;
    const event = { defaultPrevented: false, preventDefault() { this.defaultPrevented = true; } };
    this.emit("close", event);
    if (!event.defaultPrevented) this.destroy();
  }
  destroy() { if (this._destroyed) return; this._do("close"); this._closed(); }
  _closed() {
    if (this._destroyed) return;
    this._destroyed = true;
    windows.delete(this.id);
    if (focused === this) focused = null;
    this.emit("closed");
    this.webContents.emit("destroyed");
    if (windows.size === 0 && !quitting) {
      // As Electron: with no 'window-all-closed' listener the app quits; with one, the app decides.
      if (app.listenerCount("window-all-closed") > 0) app.emit("window-all-closed");
      else quit(0);
    }
  }
}

// ---- ipcMain ----
const ipcMain = new EventEmitter();
const handlers = new Map();
Object.assign(ipcMain, {
  handle(channel, handler) {
    if (handlers.has(channel)) throw new Error(`Attempted to register a second handler for '${channel}'`);
    handlers.set(channel, handler);
  },
  handleOnce(channel, handler) { ipcMain.handle(channel, (...args) => { handlers.delete(channel); return handler(...args); }); },
  removeHandler(channel) { handlers.delete(channel); },
});
const eventFor = (win, channel) => {
  const sender = win?.webContents ?? null;
  return { sender, senderFrame: sender ? { url: sender.getURL() } : null, frameId: 1, processId: 1, channel, reply: (replyChannel, ...args) => sender?.send(replyChannel, ...args) };
};

// ---- dialog ----
const winAndOptions = (a, b) => (a instanceof BrowserWindow ? [a, b ?? {}] : [null, a ?? {}]);
// A picked file reaches this process's own tree before the dialog's answer does, so the app reads it with fs at once.
const takeFiles = (files) => { for (const { path: at, bytes } of files ?? []) { fs.mkdirSync(path.dirname(at), { recursive: true }); fs.writeFileSync(at, bytes); } };
const dialog = {
  async showOpenDialog(a, b) {
    const [win, options] = winAndOptions(a, b);
    const answer = await call("dialog.open", { win: win?.id ?? null, options: { title: options.title ?? null, filters: options.filters ?? [], properties: options.properties ?? ["openFile"] } });
    takeFiles(answer.files);
    return { canceled: answer.canceled, filePaths: answer.filePaths };
  },
  async showSaveDialog(a, b) {
    const [win, options] = winAndOptions(a, b);
    const answer = await call("dialog.save", { win: win?.id ?? null, options: { title: options.title ?? null, defaultPath: options.defaultPath ?? null, filters: options.filters ?? [] } });
    return { canceled: answer.canceled, filePath: answer.filePath };
  },
  showOpenDialogSync() { return unsupported("sendSync", "dialog.showOpenDialogSync"); },
  showSaveDialogSync() { return unsupported("sendSync", "dialog.showSaveDialogSync"); },
  showErrorBox(title, content) { process.stderr.write(`${title}\n${content}\n`); },
};

// ---- shell, net ----
const shell = {
  openExternal: (url) => call("external.open", { url: String(url) }),
  openPath: async () => "opening a path with the system's own app is not something a tab can do",
};
const net = {
  async fetch(input, init = {}) {
    const url = typeof input === "string" ? input : String(input?.url ?? input);
    const body = init.body == null ? null : typeof init.body === "string" ? init.body : new Uint8Array(init.body);
    const answer = await call("net.fetch", { url, init: { method: init.method ?? "GET", headers: Object.fromEntries(new Headers(init.headers ?? {})), body } });
    return new Response(answer.body, { status: answer.status, statusText: answer.statusText, headers: answer.headers });
  },
  isOnline: () => true,
};

// ---- What a browser cannot give: each a named refusal from decide.mjs ----
class Tray { constructor() { unsupported("tray", "new Tray"); } }
const globalShortcut = {
  register: () => unsupported("globalShortcut", "globalShortcut.register"),
  registerAll: () => unsupported("globalShortcut", "globalShortcut.registerAll"),
  isRegistered: () => false,
  unregister: () => {},
  unregisterAll: () => {},
};
class Menu {
  static buildFromTemplate() { return unsupported("menu", "Menu.buildFromTemplate"); }
  // No menu is what a window here has: asking for none is granted, asking for one is refused.
  static setApplicationMenu(menu) { if (menu !== null) unsupported("menu", "Menu.setApplicationMenu"); }
  static getApplicationMenu() { return null; }
  constructor() { unsupported("menu", "new Menu"); }
}
class MenuItem { constructor() { unsupported("menu", "new MenuItem"); } }
const protocol = Object.fromEntries(["registerSchemesAsPrivileged", "handle", "registerFileProtocol", "registerBufferProtocol", "registerStringProtocol", "registerHttpProtocol", "registerStreamProtocol", "interceptFileProtocol"].map((name) => [name, () => unsupported("protocol", `protocol.${name}`)]));
const autoUpdater = new EventEmitter();
for (const name of ["setFeedURL", "checkForUpdates", "quitAndInstall", "getFeedURL"]) autoUpdater[name] = () => unsupported("autoUpdater", `autoUpdater.${name}`);

// ---- What the host tells ----
port.addEventListener("message", (event) => {
  const message = event.data;
  if (message.reply !== undefined) {
    const pending = calls.get(message.reply);
    calls.delete(message.reply);
    if (!pending) return;
    if (message.error) pending.reject(fromWire(message.error)); else pending.resolve(message.value);
    return;
  }
  if (message.ipc) {
    const { win, channel, args } = message.ipc;
    ipcMain.emit(channel, eventFor(windows.get(win), channel), ...args);
    return;
  }
  if (message.invoke) {
    const { win, id, channel, args } = message.invoke;
    const handler = handlers.get(channel);
    const answer = (payload) => port.postMessage({ call: { id: 0, op: "ipc.answer", args: { win, id, ...payload } } });
    if (!handler) { answer({ error: { message: `No handler registered for '${channel}'` } }); return; }
    Promise.resolve().then(() => handler(eventFor(windows.get(win), channel), ...args)).then((value) => answer({ value }), (error) => answer({ error: toWire(error) }));
    return;
  }
  if (message.window) {
    const { win: id, event: name } = message.window;
    const win = windows.get(id);
    if (!win) return;
    if (name === "closed") { win._closed(); return; }
    if (name === "focus") { focused = win; win.emit("focus"); app.emit("browser-window-focus", {}, win); return; }
    if (name === "did-finish-load") { win.webContents._loaded = true; win.webContents.emit("dom-ready"); win.webContents.emit("did-finish-load"); if (!win._shown) { win._shown = true; win.emit("ready-to-show"); } return; }
    if (name === "page-title-updated") { win._title = message.window.value; win.emit("page-title-updated", {}, message.window.value); }
  }
});
port.start?.();

// The app is ready once its main script has run to its end, as Electron's 'ready' follows the main script.
setTimeout(() => { ready = true; app.emit("will-finish-launching"); app.emit("ready", {}, {}); readyResolve(); }, 0);

module.exports = {
  app, BrowserWindow, ipcMain, dialog, shell, net, Tray, globalShortcut, Menu, MenuItem, protocol, autoUpdater,
  webContents: { getAllWebContents: () => [...windows.values()].map((w) => w.webContents), fromId: (id) => windows.get(id)?.webContents ?? null },
  // Electron's own process.versions.electron, as this shim gives it (decide.mjs's host fills `versions`).
  get versions() { return given.versions ?? {}; },
};
if (given.versions) Object.assign(process.versions, given.versions);
