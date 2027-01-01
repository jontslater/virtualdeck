const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('promisesMicAPI', {
  onConfig: (cb) => ipcRenderer.on('promises-mic-config', (_e, cfg) => cb(cfg)),
  sendChunk: (payload) => ipcRenderer.send('promises-mic-pcm-chunk', payload),
  ready: () => ipcRenderer.send('promises-mic-ready'),
  getInjectWav: () => ipcRenderer.invoke('promises-recap-get-inject-wav'),
  injectDone: (payload) => ipcRenderer.send('promises-mic-inject-done', payload),
});