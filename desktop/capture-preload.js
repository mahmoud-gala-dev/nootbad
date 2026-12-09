const { contextBridge, ipcRenderer } = require('electron')

contextBridge.exposeInMainWorld('nootbadCapture', {
  save: (text) => ipcRenderer.invoke('capture:save', text),
  close: () => ipcRenderer.invoke('capture:close'),
  onReset: (cb) => ipcRenderer.on('capture:reset', () => { try { cb() } catch (e) {} }),
})
