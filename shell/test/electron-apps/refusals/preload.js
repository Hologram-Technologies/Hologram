const { contextBridge, ipcRenderer } = require('electron')

contextBridge.exposeInMainWorld('features', {
  try: (name) => ipcRenderer.invoke('try', name),
  sendSync: () => { try { ipcRenderer.sendSync('ping'); return { name: 'sendSync', refusal: null } } catch (error) { return { name: 'sendSync', refusal: error.refusal ?? null, message: error.message } } },
})
