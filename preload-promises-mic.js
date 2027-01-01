const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('promisesMicAPI', {
  onConfig: (cb) => ipcRenderer.on('promises-mic-config', (_e, cfg) => cb(cfg)),
  sendChunk: (payload) => ipcRenderer.send('promises-mic-pcm-chunk', payload),
  ready: () => ipcRenderer.send('promises-mic-ready'),
});