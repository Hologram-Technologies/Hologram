// Hologram as a desktop app: the site in a window of its own, with its Browser as real Chromium (browser-views.cjs).
//
// The window shows Hologram's own pages and nothing else: it navigates only within Hologram's origin, opens no other
// window, and is sandboxed with the page's own context isolated from the preload. The one bridge it is given is the
// Browser's (preload.cjs). Hologram's own page may use the microphone (voice) and the clipboard; every other device
// permission, and any page that is not Hologram's, is refused. What the Browser's views may do is their own judge's
// (ui/app/src/BrowserViews.lex.tex).
//
// It keeps itself current: a new release is fetched in the background and put in place when the app next quits
// (electron-updater, from the desktop-latest release the desktop workflow keeps). And a hologram:// link opens it:
// hologram://open/<path> shows that page of Hologram in the window that is already open, or in a new one.
//
//   npm start --prefix desktop                 the published site
//   npm start --prefix desktop -- --dev        a local build (http://localhost:4173, `node serve` in shell/)
"use strict";
const { app, BrowserWindow, ipcMain, session, shell } = require("electron");
const path = require("node:path");
const { attachBrowser } = require("./browser-views.cjs");

const dev = process.argv.includes("--dev");
const ORIGIN = dev ? "http://localhost:4173" : "https://gethologram.ai";
const isHologram = (url) => { try { return new URL(url).origin === ORIGIN; } catch { return false; } };
// Hologram's own page: voice and the clipboard; nothing else, and nothing for any other page.
const HOLOGRAM_MAY = new Set(["media", "clipboard-read", "clipboard-sanitized-write", "fullscreen"]);
const { pageOf: pageAt, HOME } = require("./links.cjs");
const pageOf = (link) => pageAt(link, ORIGIN);

// One app at a time: a second start (a hologram:// link, a second click) hands its link to the first and ends.
if (!app.requestSingleInstanceLock()) { app.quit(); return; }
let win = null;
const linkIn = (argv) => argv.find((a) => a.startsWith("hologram://"));
function show(url) {
  if (!win) return;
  if (url && win.webContents.getURL() !== url) win.loadURL(url);
  if (win.isMinimized()) win.restore();
  win.show(); win.focus();
}
app.on("second-instance", (_event, argv) => show(pageOf(linkIn(argv) ?? "")));
let pending = pageOf(linkIn(process.argv) ?? "");
app.on("open-url", (event, link) => { event.preventDefault(); const to = pageOf(link); if (win) show(to); else pending = to; });
if (!dev) app.setAsDefaultProtocolClient("hologram"); else if (process.defaultApp) app.setAsDefaultProtocolClient("hologram", process.execPath, [path.resolve(process.argv[1])]);

app.whenReady().then(() => {
  session.defaultSession.setPermissionRequestHandler((wc, permission, done) => done(isHologram(wc.getURL()) && HOLOGRAM_MAY.has(permission)));
  session.defaultSession.setPermissionCheckHandler((wc, permission) => Boolean(wc && isHologram(wc.getURL()) && HOLOGRAM_MAY.has(permission)));
  win = new BrowserWindow({
    width: 1480, height: 940, minWidth: 900, minHeight: 600, backgroundColor: "#141414", title: "Hologram", autoHideMenuBar: true, show: false,
    webPreferences: { preload: path.join(__dirname, "preload.cjs"), contextIsolation: true, sandbox: true, nodeIntegration: false, spellcheck: true },
  });
  attachBrowser({ win, ipcMain, hologramOrigin: isHologram });
  // A link out of Hologram opens in the person's own browser; the window stays Hologram's.
  win.webContents.on("will-navigate", (event, url) => { if (!isHologram(url)) { event.preventDefault(); if (/^https?:/.test(url)) shell.openExternal(url); } });
  win.webContents.setWindowOpenHandler(({ url }) => { if (/^https?:/.test(url)) shell.openExternal(url); return { action: "deny" }; });
  // Shown at its first painted frame, never as an empty white window.
  win.once("ready-to-show", () => win.show());
  // For the desktop benchmark only (bench/native/desktop.mjs): when HOLOGRAM_BENCH names a file, it is written once,
  // when Hologram's main frame has finished loading, the same moment the Tauri app marks. Nothing else reads it.
  if (process.env.HOLOGRAM_BENCH) win.webContents.once("did-finish-load", () => require("node:fs").writeFileSync(process.env.HOLOGRAM_BENCH, "loaded"));
  win.on("closed", () => { win = null; });
  win.loadURL(pending ?? `${ORIGIN}${HOME}`);
  // Kept current in the background: a release is downloaded while the app is used, and installed when it quits;
  // the system's own notification says so once. Checked at start and every six hours. A build run from source
  // (npm start) has nothing to update.
  if (app.isPackaged) {
    const { autoUpdater } = require("electron-updater");
    autoUpdater.disableWebInstaller = true;
    const check = () => autoUpdater.checkForUpdatesAndNotify().catch(() => {});
    check();
    setInterval(check, 6 * 60 * 60 * 1000).unref?.();
  }
});
app.on("window-all-closed", () => app.quit());
