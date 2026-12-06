// The bridge Hologram's page calls to drive its Browser in the Electron app (browser-views.cjs): `hologramBrowser`.
// Each call is a request the main process answers; `onEvent` hears each tab's page (address, title, loading, back and
// forward) and its popups. Only Hologram's own page is given it: the main process checks the sender too.
"use strict";
const { contextBridge, ipcRenderer } = require("electron");

const ask = (name) => (body) => ipcRenderer.invoke(`browser:${name}`, body);
contextBridge.exposeInMainWorld("hologramBrowser", Object.freeze({
  open: ask("open"), navigate: ask("navigate"), show: ask("show"), hide: ask("hide"),
  back: ask("back"), forward: ask("forward"), reload: ask("reload"), close: ask("close"),
  snapshot: ask("snapshot"), act: ask("act"),
  onEvent: (listener) => { const hear = (_event, body) => listener(body); ipcRenderer.on("browser:event", hear); return () => ipcRenderer.removeListener("browser:event", hear); },
}));
