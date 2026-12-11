const { contextBridge, ipcRenderer } = require('electron');

const popoutArg = (process.argv.find((a) => a.startsWith('--vd-popout=')) || '').split('=')[1] || '';

contextBridge.exposeInMainWorld('__VD_POPOUT_ID__', popoutArg);

contextBridge.exposeInMainWorld('popoutAPI', {
  getConfig: () => ipcRenderer.invoke('popouts-get-config'),
  getMainConfig: () => ipcRenderer.invoke('get-config'),
  saveConfig: (cfg) => ipcRenderer.invoke('popouts-save-config', cfg),
  open: (id) => ipcRenderer.invoke('popouts-open', id),
  close: (id) => ipcRenderer.invoke('popouts-close', id),
  arrange: () => ipcRenderer.invoke('popouts-arrange'),
  getStreamStats: () => ipcRenderer.invoke('popouts-get-stream-stats'),
  listButtons: () => ipcRenderer.invoke('popouts-list-buttons'),
  triggerButton: (payload) => ipcRenderer.invoke('popouts-trigger-button', payload),
  getViewerCount: () => ipcRenderer.invoke('get-viewer-count'),
  getFollowerCount: () => ipcRenderer.invoke('get-follower-count'),
  getSubscriberStats: () => ipcRenderer.invoke('get-subscriber-stats'),
  isStreamLive: () => ipcRenderer.invoke('is-stream-live'),
  loadSkin: (skinId) => ipcRenderer.invoke('load-skin', skinId),
  onTwitchChatEvent: (cb) => ipcRenderer.on('twitch-chat-event', (_e, d) => cb(d)),
  onTwitchEventSub: (cb) => ipcRenderer.on('twitch-eventsub', (_e, d) => cb(d)),
  onThemeChange: (cb) => ipcRenderer.on('theme-change', (_e, t) => cb(t)),
  onPopoutsConfigChanged: (cb) => ipcRenderer.on('popouts-config-changed', (_e, c) => cb(c)),
  onMicSample: (cb) => ipcRenderer.on('popouts-mic-sample', (_e, s) => cb(s)),
  onRavenReply: (cb) => ipcRenderer.on('popouts-raven-reply', (_e, p) => cb(p)),
  onRefreshUi: (cb) => ipcRenderer.on('refresh-ui', () => cb()),
  sendMicSample: (sample) => ipcRenderer.send('popouts-mic-sample', sample),
  sendRavenReply: (payload) => ipcRenderer.send('popouts-raven-reply', payload),
  minimize: () => ipcRenderer.send('popout-window-minimize'),
  closeSelf: () => ipcRenderer.send('popout-window-close'),
  setDockPinned: (pinned) => ipcRenderer.invoke('popouts-set-dock-pinned', pinned),
  onStreamerReminder: (cb) => ipcRenderer.on('popouts-streamer-reminder', (_e, p) => cb(p)),
  talkingPointsSkip: () => ipcRenderer.invoke('talking-points-skip'),
});