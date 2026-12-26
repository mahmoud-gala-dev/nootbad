const { contextBridge, ipcRenderer } = require('electron')

contextBridge.exposeInMainWorld('nootbadDesktop', {
  onCapture: (cb) => ipcRenderer.on('nootbad:capture', (_e, items) => { try { cb(items || []) } catch (e) {} }),
  ack: (id) => ipcRenderer.send('capture:ack', id),
  ready: () => ipcRenderer.send('capture:ready'),
  info: () => ipcRenderer.invoke('app:info'),
  paste: (text) => ipcRenderer.invoke('voice:paste', String(text || '')),
})
