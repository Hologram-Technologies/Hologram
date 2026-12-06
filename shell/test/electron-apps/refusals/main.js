// Asks for each Electron feature a browser cannot give, and shows what came back. Each must be a named refusal.
const { app, BrowserWindow, ipcMain, Tray, globalShortcut, Menu, protocol, autoUpdater } = require('electron')
const path = require('node:path')

const features = {
  tray: () => new Tray(path.join(__dirname, 'icon.png')),
  globalShortcut: () => globalShortcut.register('CommandOrControl+Shift+K', () => {}),
  menu: () => Menu.setApplicationMenu(Menu.buildFromTemplate([{ label: 'File' }])),
  protocol: () => protocol.handle('app', () => new Response('')),
  autoUpdater: () => autoUpdater.checkForUpdates(),
  nativeAddon: () => require('./native/addon.node'),
  singleInstance: () => app.requestSingleInstanceLock(),
}

ipcMain.handle('try', (_event, name) => {
  try { features[name](); return { name, refusal: null } } catch (error) { return { name, refusal: error.refusal ?? null, message: error.message } }
})

app.whenReady().then(() => {
  const win = new BrowserWindow({ width: 640, height: 420, webPreferences: { preload: path.join(__dirname, 'preload.js') } })
  win.loadFile('index.html')
})
