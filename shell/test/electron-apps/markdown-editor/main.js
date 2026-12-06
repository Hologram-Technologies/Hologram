// A small Markdown editor, written as any Electron app is: dialogs and files in the main process, a preload that
// gives the page a narrow API over ipc through contextBridge. Nothing in it knows it runs in a tab.
const { app, BrowserWindow, dialog, ipcMain } = require('electron')
const fs = require('node:fs/promises')
const path = require('node:path')

let current = null

ipcMain.handle('file:open', async (event) => {
  const win = BrowserWindow.fromWebContents(event.sender)
  const { canceled, filePaths } = await dialog.showOpenDialog(win, { properties: ['openFile'], filters: [{ name: 'Markdown', extensions: ['md'] }] })
  if (canceled) return null
  current = filePaths[0]
  win.setTitle(`${path.basename(current)} - Markdown Editor`)
  return { path: current, text: await fs.readFile(current, 'utf8') }
})

ipcMain.handle('file:save', async (event, text, saveAs) => {
  const win = BrowserWindow.fromWebContents(event.sender)
  if (!current || saveAs) {
    const { canceled, filePath } = await dialog.showSaveDialog(win, { defaultPath: current ?? 'untitled.md' })
    if (canceled) return null
    current = filePath
  }
  await fs.writeFile(current, text)
  win.setTitle(`${path.basename(current)} - Markdown Editor`)
  event.sender.send('file:saved', current)
  return current
})

app.whenReady().then(() => {
  const win = new BrowserWindow({ width: 900, height: 600, webPreferences: { preload: path.join(__dirname, 'preload.js') } })
  win.loadFile('index.html')
})

app.on('window-all-closed', () => app.quit())
