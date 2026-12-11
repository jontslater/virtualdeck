'use strict';

const path = require('path');
const {
  POPOUT_IDS,
  POPOUT_LABELS,
  sortedEnabledEntries,
} = require('./definitions');
const { readPopoutsFromPreferences, patchPopoutsConfig, getPopoutEntry } = require('./store');

/**
 * @param {object} deps
 */
function createPopoutManager(deps) {
  const {
    app,
    BrowserWindow,
    screen,
    ipcMain,
    getStoredPreferences,
    saveStoredPreferences,
    getMainWindow,
    broadcastChannel,
    getStreamSessionSnapshot,
    getLicenseGatePopout,
    getViewerCount,
    onTrayMenuRefresh,
    getDeckButtonsForPopout,
    getActiveTheme,
    onMicSample,
    streamerReminderService,
  } = deps;

  /** @type {Map<string, import('electron').BrowserWindow>} */
  const windows = new Map();
  let dockedWindow = null;
  let micMonitorWindow = null;
  let config = readPopoutsFromPreferences(getStoredPreferences);
  let saveBoundsTimer = null;

  function persist(patchFn) {
    config = patchPopoutsConfig(getStoredPreferences, saveStoredPreferences, patchFn);
    return config;
  }

  function applyThemeToWindow(targetWin, themeName) {
    if (!themeName || !targetWin || targetWin.isDestroyed()) return;
    try {
      targetWin.webContents.send('theme-change', themeName);
    } catch {
      // ignore
    }
  }

  function sendActiveThemeToWindow(targetWin) {
    if (!targetWin || targetWin.isDestroyed()) return;
    try {
      const theme = typeof getActiveTheme === 'function' ? getActiveTheme() : null;
      if (theme) applyThemeToWindow(targetWin, theme);
    } catch {
      // ignore
    }
  }

  function pushThemeToAllPopouts(themeName) {
    if (!themeName) return;
    for (const win of windows.values()) {
      applyThemeToWindow(win, themeName);
    }
    if (dockedWindow && !dockedWindow.isDestroyed()) {
      applyThemeToWindow(dockedWindow, themeName);
    }
  }

  function getConfig() {
    config = readPopoutsFromPreferences(getStoredPreferences);
    return config;
  }

  function popoutPreloadArgs(popoutId) {
    return [`--vd-popout=${popoutId}`];
  }

  function createPopoutWindow(entry, opts = {}) {
    const { docked = false, dockIndex = 0 } = opts;
    const b = docked ? config.dockBounds : entry.bounds;
    const win = new BrowserWindow({
      x: b.x,
      y: b.y,
      width: b.width,
      height: b.height,
      minWidth: docked ? 560 : 200,
      minHeight: docked ? 320 : 160,
      frame: !!entry.framed,
      transparent: !entry.framed,
      hasShadow: !!entry.framed,
      resizable: true,
      show: false,
      skipTaskbar: docked,
      alwaysOnTop: docked
        ? getConfig().dockPinnedOnTop !== false
        : !!entry.alwaysOnTop,
      title: POPOUT_LABELS[entry.id] || entry.id,
      webPreferences: {
        preload: path.join(__dirname, '..', '..', 'preload-popouts.js'),
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: false,
        additionalArguments: popoutPreloadArgs(entry.id),
      },
    });
    const popoutsDir = path.join(__dirname, '..', '..', 'public', 'popouts');
    if (docked) {
      void win.loadFile(path.join(popoutsDir, 'docked-shell.html'));
    } else {
      void win.loadFile(path.join(popoutsDir, 'shell.html'), {
        search: `?id=${encodeURIComponent(entry.id)}`,
      });
    }
    win.webContents.once('did-finish-load', () => {
      sendActiveThemeToWindow(win);
    });
    win.once('ready-to-show', () => {
      try {
        win.setOpacity(typeof entry.opacity === 'number' ? entry.opacity : 0.92);
        win.show();
      } catch {
        win.show();
      }
    });
    const scheduleBoundsSave = (patchFn) => {
      if (saveBoundsTimer) clearTimeout(saveBoundsTimer);
      saveBoundsTimer = setTimeout(() => {
        if (win.isDestroyed()) return;
        const bounds = win.getBounds();
        persist(patchFn(bounds));
      }, 400);
    };
    if (docked) {
      win.on('move', () =>
        scheduleBoundsSave((bounds) => (cfg) => ({ ...cfg, dockBounds: bounds })),
      );
      win.on('resize', () =>
        scheduleBoundsSave((bounds) => (cfg) => ({ ...cfg, dockBounds: bounds })),
      );
    } else {
      win.on('move', () =>
        scheduleBoundsSave((bounds) => (cfg) => ({
          ...cfg,
          entries: cfg.entries.map((e) =>
            e.id === entry.id ? { ...e, bounds, open: true } : e,
          ),
        })),
      );
      win.on('resize', () =>
        scheduleBoundsSave((bounds) => (cfg) => ({
          ...cfg,
          entries: cfg.entries.map((e) =>
            e.id === entry.id ? { ...e, bounds, open: true } : e,
          ),
        })),
      );
      win.on('closed', () => {
        windows.delete(entry.id);
        persist((cfg) => ({
          ...cfg,
          entries: cfg.entries.map((e) =>
            e.id === entry.id ? { ...e, open: false } : e,
          ),
        }));
      });
    }
    return win;
  }

  function ensureMicMonitor() {
    const reminders = getPopoutEntry(getConfig(), 'reminders');
    const hasTalking =
      reminders &&
      Array.isArray(reminders.customization?.items) &&
      reminders.customization.items.some((i) => i && i.triggerType === 'talking');
  if (!hasTalking) {
      if (micMonitorWindow && !micMonitorWindow.isDestroyed()) {
        micMonitorWindow.close();
        micMonitorWindow = null;
      }
      return;
    }
    if (micMonitorWindow && !micMonitorWindow.isDestroyed()) return;
    micMonitorWindow = new BrowserWindow({
      show: false,
      width: 200,
      height: 120,
      webPreferences: {
        nodeIntegration: false,
        contextIsolation: true,
        preload: path.join(__dirname, '..', '..', 'preload-popouts.js'),
        sandbox: false,
        additionalArguments: ['--vd-popout=mic-monitor'],
      },
    });
    micMonitorWindow.loadFile(path.join(__dirname, '..', '..', 'public', 'popouts', 'mic-monitor.html'));
    micMonitorWindow.on('closed', () => {
      micMonitorWindow = null;
    });
  }

  function openPopout(id) {
    if (!POPOUT_IDS.includes(id)) return { ok: false, error: 'unknown_popout' };
    const gate = typeof getLicenseGatePopout === 'function' ? getLicenseGatePopout(id) : { allowed: true };
    if (!gate.allowed) return { ok: false, error: gate.reason || 'license' };

    getConfig();
    if (config.dockCombined) {
      return openDocked();
    }
    let win = windows.get(id);
    if (win && !win.isDestroyed()) {
      win.show();
      win.focus();
      return { ok: true };
    }
    const entry = getPopoutEntry(config, id);
    if (!entry) return { ok: false, error: 'missing_entry' };
    win = createPopoutWindow({ ...entry, enabled: true });
    windows.set(id, win);
    persist((cfg) => ({
      ...cfg,
      entries: cfg.entries.map((e) =>
        e.id === id ? { ...e, enabled: true, open: true } : e,
      ),
    }));
    ensureMicMonitor();
    return { ok: true };
  }

  function closePopout(id) {
    const win = windows.get(id);
    if (win && !win.isDestroyed()) win.close();
    if (dockedWindow && !dockedWindow.isDestroyed()) {
      dockedWindow.close();
      dockedWindow = null;
    }
    persist((cfg) => ({
      ...cfg,
      entries: cfg.entries.map((e) => (e.id === id ? { ...e, open: false } : e)),
    }));
    return { ok: true };
  }

  function openDocked() {
    if (dockedWindow && !dockedWindow.isDestroyed()) {
      dockedWindow.show();
      dockedWindow.focus();
      return { ok: true };
    }
    for (const w of windows.values()) {
      if (!w.isDestroyed()) w.close();
    }
    windows.clear();
    const fakeEntry = {
      id: 'docked',
      framed: true,
      alwaysOnTop: config.dockPinnedOnTop !== false,
      opacity: 0.95,
      bounds: config.dockBounds,
    };
    dockedWindow = createPopoutWindow(fakeEntry, { docked: true });
    dockedWindow.on('closed', () => {
      dockedWindow = null;
    });
    ensureMicMonitor();
    return { ok: true };
  }

  function arrangePopouts() {
    getConfig();
    if (config.dockCombined) return openDocked();
    const enabled = sortedEnabledEntries(config).filter((e) => e.open || e.enabled);
    let y = config.arrangeAnchor.y;
    const x = config.arrangeAnchor.x;
    const gap = config.arrangeGap || 8;
    for (const entry of enabled) {
      const win = windows.get(entry.id);
      const h = entry.bounds.height || 280;
      if (win && !win.isDestroyed()) {
        win.setBounds({
          x,
          y,
          width: entry.bounds.width || 320,
          height: h,
        });
        y += h + gap;
      } else if (entry.enabled) {
        openPopout(entry.id);
        const w2 = windows.get(entry.id);
        if (w2 && !w2.isDestroyed()) {
          w2.setBounds({
            x,
            y,
            width: entry.bounds.width || 320,
            height: h,
          });
          y += h + gap;
        }
      }
    }
    return { ok: true };
  }

  function broadcast(channel, payload) {
    for (const win of windows.values()) {
      if (!win.isDestroyed()) {
        try {
          win.webContents.send(channel, payload);
        } catch {
          // ignore
        }
      }
    }
    if (dockedWindow && !dockedWindow.isDestroyed()) {
      try {
        dockedWindow.webContents.send(channel, payload);
      } catch {
        // ignore
      }
    }
    if (micMonitorWindow && !micMonitorWindow.isDestroyed()) {
      try {
        micMonitorWindow.webContents.send(channel, payload);
      } catch {
        // ignore
      }
    }
  }

  function getTrayMenuItems() {
    getConfig();
    const enabled = sortedEnabledEntries(config);
    if (!enabled.length) {
      return [{ label: 'Pop-outs (none enabled)', enabled: false }];
    }
    if (config.dockCombined) {
      return [
        {
          label: 'Open pop-out box',
          click: () => openDocked(),
        },
      ];
    }
    return enabled.map((e) => ({
      label: `Open ${POPOUT_LABELS[e.id] || e.id}`,
      click: () => openPopout(e.id),
    }));
  }

  function registerIpc() {
    ipcMain.handle('popouts-get-config', async () => getConfig());
    ipcMain.handle('popouts-save-config', async (_e, nextConfig) => {
      persist(() => nextConfig);
      ensureMicMonitor();
      broadcast('popouts-config-changed', getConfig());
      if (typeof onTrayMenuRefresh === 'function') onTrayMenuRefresh();
      return getConfig();
    });
    ipcMain.handle('popouts-open', async (_e, id) => openPopout(id));
    ipcMain.handle('popouts-open-box', async () => openDocked());
    ipcMain.handle('popouts-set-dock-pinned', async (_e, pinned) => {
      const value = !!pinned;
      persist((cfg) => ({ ...cfg, dockPinnedOnTop: value }));
      if (dockedWindow && !dockedWindow.isDestroyed()) {
        try {
          dockedWindow.setAlwaysOnTop(value);
        } catch {
          // ignore
        }
      }
      broadcast('popouts-config-changed', getConfig());
      return getConfig();
    });
    ipcMain.handle('popouts-close', async (_e, id) => closePopout(id));
    ipcMain.handle('popouts-arrange', async () => arrangePopouts());
    ipcMain.handle('popouts-toggle-docked', async (_e, docked) => {
      persist((cfg) => ({ ...cfg, dockCombined: !!docked }));
      if (docked) {
        for (const w of windows.values()) {
          if (!w.isDestroyed()) w.close();
        }
        windows.clear();
        return openDocked();
      }
      if (dockedWindow && !dockedWindow.isDestroyed()) dockedWindow.close();
      return { ok: true };
    });
    ipcMain.handle('popouts-get-stream-stats', async () => {
      const snap =
        typeof getStreamSessionSnapshot === 'function' ? getStreamSessionSnapshot() : {};
      let viewers = null;
      try {
        if (typeof getViewerCount === 'function') viewers = await getViewerCount();
      } catch {
        viewers = null;
      }
      return { ...snap, viewers };
    });
    ipcMain.handle('popouts-sync-theme', async () => {
      const theme = typeof getActiveTheme === 'function' ? getActiveTheme() : 'dark';
      pushThemeToAllPopouts(theme);
      return { theme };
    });
    ipcMain.handle('popouts-list-buttons', async () => {
      if (typeof getDeckButtonsForPopout === 'function') {
        try {
          return await getDeckButtonsForPopout();
        } catch (e) {
          console.warn('[popouts] getDeckButtonsForPopout failed:', e && e.message);
        }
      }
      return { buttons: [], pages: 1 };
    });
    ipcMain.handle('popouts-trigger-button', async (_e, payload) => {
      const main = getMainWindow();
      if (!main || main.isDestroyed()) return { ok: false };
      const id = payload && payload.buttonId;
      const label = payload && payload.label;
      const ident = id || label;
      if (!ident) return { ok: false };
      main.webContents.send('trigger-media', ident);
      return { ok: true };
    });
    ipcMain.on('popouts-mic-sample', (_e, sample) => {
      if (typeof onMicSample === 'function') onMicSample(sample);
      broadcast('popouts-mic-sample', sample);
    });
    if (streamerReminderService) {
      ipcMain.handle('talking-points-skip', async () => streamerReminderService.skipToNextFact());
      streamerReminderService.start();
    }
    ipcMain.on('popouts-raven-reply', (_e, payload) => {
      broadcast('popouts-raven-reply', payload);
    });
  }

  registerIpc();

  return {
    getConfig,
    persist,
    openPopout,
    closePopout,
    arrangePopouts,
    broadcast,
    pushTheme: pushThemeToAllPopouts,
    getTrayMenuItems,
    ensureMicMonitor,
    openDocked,
  };
}

module.exports = { createPopoutManager };