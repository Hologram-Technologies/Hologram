// Hologram as a desktop app: the site in a window of its own, with its Browser as real Chromium (browser-views.cjs).
//
// The window shows Hologram's own pages and nothing else: it navigates only within Hologram's origin, opens no other
// window, and is sandboxed with the page's own context isolated from the preload. The one bridge it is given is the
// Browser's (preload.cjs). Hologram's own page may use the microphone (voice) and the clipboard; every other device
// permission, and any page that is not Hologram's, is refused. What the Browser's views may do is their own judge's
// (ui/app/src/BrowserViews.lex.tex).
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

app.whenReady().then(() => {
  session.defaultSession.setPermissionRequestHandler((wc, permission, done) => done(isHologram(wc.getURL()) && HOLOGRAM_MAY.has(permission)));
  session.defaultSession.setPermissionCheckHandler((wc, permission) => Boolean(wc && isHologram(wc.getURL()) && HOLOGRAM_MAY.has(permission)));
  const win = new BrowserWindow({
    width: 1480, height: 940, minWidth: 900, minHeight: 600, backgroundColor: "#141414", title: "Hologram", autoHideMenuBar: true, show: false,
    webPreferences: { preload: path.join(__dirname, "preload.cjs"), contextIsolation: true, sandbox: true, nodeIntegration: false, spellcheck: true },
  });
  attachBrowser({ win, ipcMain, hologramOrigin: isHologram });
  // A link out of Hologram opens in the person's own browser; the window stays Hologram's.
  win.webContents.on("will-navigate", (event, url) => { if (!isHologram(url)) { event.preventDefault(); if (/^https?:/.test(url)) shell.openExternal(url); } });
  win.webContents.setWindowOpenHandler(({ url }) => { if (/^https?:/.test(url)) shell.openExternal(url); return { action: "deny" }; });
  // Shown at its first painted frame, never as an empty white window.
  win.once("ready-to-show", () => win.show());
  win.loadURL(`${ORIGIN}/agents.html`);
});
app.on("window-all-closed", () => app.quit());
