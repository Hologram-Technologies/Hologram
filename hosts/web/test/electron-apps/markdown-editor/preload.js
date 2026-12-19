const { contextBridge, ipcRenderer } = require('electron')

contextBridge.exposeInMainWorld('editor', {
  open: () => ipcRenderer.invoke('file:open'),
  save: (text) => ipcRenderer.invoke('file:save', text, false),
  saveAs: (text) => ipcRenderer.invoke('file:save', text, true),
  onSaved: (listener) => ipcRenderer.on('file:saved', (_event, path) => listener(path)),
})
