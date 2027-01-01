const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('promisesRecapAPI', {
  get: (id) => ipcRenderer.invoke('promises-recap-get', id),
  save: (recap) => ipcRenderer.invoke('promises-recap-save', recap),
  exportDiscord: (recapId) => ipcRenderer.invoke('promises-recap-export-discord', { recapId }),
  onLoad: (cb) => ipcRenderer.on('promises-recap-load', (_e, p) => cb(p)),
});