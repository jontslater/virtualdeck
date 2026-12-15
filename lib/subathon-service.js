const fs = require('fs');
const {
  migrateSubathonConfig,
  resolveRemainingMs,
  baseExtensionSecondsForEvent,
  buildSubathonBroadcastData,
  applyMaxEndCap,
  getActiveMultiplier,
} = require('./subathon-config');

/**
 * @param {string} configPath
 */
function createSubathonService(configPath) {
  let tickTimer = null;
  let persistDirty = false;

  function loadConfig() {
    try {
      if (fs.existsSync(configPath)) {
        return migrateSubathonConfig(JSON.parse(fs.readFileSync(configPath, 'utf-8')));
      }
    } catch (e) {
      console.error('[Subathon] load failed:', e);
    }
    return migrateSubathonConfig({});
  }

  function saveConfig(cfg) {
    const migrated = migrateSubathonConfig(cfg);
    try {
      fs.writeFileSync(configPath, JSON.stringify(migrated, null, 2));
    } catch (e) {
      console.error('[Subathon] save failed:', e);
    }
    return migrated;
  }

  function syncRunningClock(cfg, now = Date.now()) {
    const next = migrateSubathonConfig(cfg);
    if (next.timerState !== 'running') return next;
    const remaining = resolveRemainingMs(next, now);
    next.remainingMs = remaining;
    if (remaining <= 0) {
      next.timerState = 'idle';
      next.remainingMs = 0;
      next.runAnchorMs = 0;
      next.runAnchorRemainingMs = 0;
      return next;
    }
    next.runAnchorMs = now;
    next.runAnchorRemainingMs = remaining;
    return next;
  }

  function broadcast(overlayClients, cfg, extras = {}) {
    const payload = {
      type: 'subathonUpdate',
      data: buildSubathonBroadcastData(cfg, extras),
    };
    overlayClients.forEach((client) => {
      if (client.readyState === 1) {
        try {
          client.send(JSON.stringify(payload));
        } catch (err) {
          console.error('[Subathon] broadcast error:', err);
        }
      }
    });
    return payload;
  }

  function broadcastAddTimeSound(overlayClients, cfg) {
    if (!cfg.addTimeSoundEnabled || !cfg.addTimeSoundPath) return;
    const msg = {
      type: 'subathonPlaySound',
      data: { path: cfg.addTimeSoundPath, volume: cfg.addTimeSoundVolume ?? 0.7 },
    };
    overlayClients.forEach((client) => {
      if (client.readyState === 1) {
        try {
          client.send(JSON.stringify(msg));
        } catch (err) {
          console.error('[Subathon] sound broadcast error:', err);
        }
      }
    });
  }

  function notifyRenderer(win, cfg, extras = {}) {
    if (win && !win.isDestroyed()) {
      win.webContents.send('subathon-state-changed', buildSubathonBroadcastData(cfg, extras));
    }
  }

  function stopTick() {
    if (tickTimer) clearInterval(tickTimer);
    tickTimer = null;
  }

  function ensureTick(overlayClients, getWin) {
    stopTick();
    tickTimer = setInterval(() => {
      let cfg = loadConfig();
      if (cfg.timerState !== 'running') {
        stopTick();
        return;
      }
      const before = resolveRemainingMs(cfg);
      cfg = syncRunningClock(cfg);
      const after = cfg.remainingMs;
      if (before !== after || persistDirty) {
        saveConfig(cfg);
        persistDirty = false;
        const ended = after <= 0 && cfg.timerState === 'idle';
        broadcast(overlayClients, cfg, ended ? { ended: true } : {});
        notifyRenderer(getWin(), cfg, ended ? { ended: true } : {});
      } else {
        broadcast(overlayClients, cfg);
      }
    }, 1000);
  }

  function startTimer(overlayClients, getWin, opts = {}) {
    let cfg = loadConfig();
    const now = Date.now();
    const durationMs =
      opts.durationMs != null
        ? Math.max(0, Number(opts.durationMs))
        : opts.useCurrentRemaining
          ? resolveRemainingMs(cfg, now)
          : cfg.startDurationMs;
    cfg.remainingMs = durationMs;
    cfg.timerState = 'running';
    cfg.runAnchorMs = now;
    cfg.runAnchorRemainingMs = durationMs;
    cfg = saveConfig(cfg);
    broadcast(overlayClients, cfg, { action: 'start' });
    notifyRenderer(getWin(), cfg, { action: 'start' });
    ensureTick(overlayClients, getWin);
    return { success: true, config: cfg };
  }

  function pauseTimer(overlayClients, getWin) {
    let cfg = loadConfig();
    if (cfg.timerState !== 'running') return { success: false, error: 'Timer is not running' };
    cfg = syncRunningClock(cfg);
    cfg.timerState = 'paused';
    cfg.runAnchorMs = 0;
    cfg.runAnchorRemainingMs = cfg.remainingMs;
    cfg = saveConfig(cfg);
    stopTick();
    broadcast(overlayClients, cfg, { action: 'pause' });
    notifyRenderer(getWin(), cfg, { action: 'pause' });
    return { success: true, config: cfg };
  }

  function resumeTimer(overlayClients, getWin) {
    let cfg = loadConfig();
    if (cfg.timerState !== 'paused') return { success: false, error: 'Timer is not paused' };
    const now = Date.now();
    cfg.timerState = 'running';
    cfg.runAnchorMs = now;
    cfg.runAnchorRemainingMs = cfg.remainingMs;
    cfg = saveConfig(cfg);
    broadcast(overlayClients, cfg, { action: 'resume' });
    notifyRenderer(getWin(), cfg, { action: 'resume' });
    ensureTick(overlayClients, getWin);
    return { success: true, config: cfg };
  }

  function togglePause(overlayClients, getWin) {
    const cfg = loadConfig();
    if (cfg.timerState === 'running') return pauseTimer(overlayClients, getWin);
    if (cfg.timerState === 'paused') return resumeTimer(overlayClients, getWin);
    return startTimer(overlayClients, getWin, { useCurrentRemaining: true });
  }

  function adjustTime(overlayClients, getWin, deltaSeconds, source = 'manual') {
    const deltaMs = Math.round(Number(deltaSeconds) * 1000);
    if (!Number.isFinite(deltaMs) || deltaMs === 0) {
      return { success: false, error: 'Invalid delta' };
    }
    let cfg = loadConfig();
    const now = Date.now();
    cfg = syncRunningClock(cfg, now);
    let remaining = cfg.remainingMs;
    if (deltaMs > 0) {
      const capped = applyMaxEndCap(remaining, deltaMs, cfg.maxEndAtMs, now);
      remaining = capped.remainingMs;
      const addedMs = capped.addedMs;
      cfg.remainingMs = remaining;
      if (cfg.timerState === 'running') {
        cfg.runAnchorMs = now;
        cfg.runAnchorRemainingMs = remaining;
      }
      cfg = saveConfig(cfg);
      const addedSec = Math.round(addedMs / 1000);
      const extras = {
        action: 'add',
        addedSeconds: addedSec,
        addedLabel: `+${addedSec}s`,
        source,
      };
      broadcast(overlayClients, cfg, extras);
      broadcastAddTimeSound(overlayClients, cfg);
      notifyRenderer(getWin(), cfg, extras);
      if (cfg.timerState === 'running') ensureTick(overlayClients, getWin);
      return { success: true, config: cfg, addedSeconds: addedSec };
    }
    remaining = Math.max(0, remaining + deltaMs);
    cfg.remainingMs = remaining;
    if (cfg.timerState === 'running') {
      cfg.runAnchorMs = now;
      cfg.runAnchorRemainingMs = remaining;
    }
    if (remaining <= 0 && cfg.timerState === 'running') {
      cfg.timerState = 'idle';
      stopTick();
    }
    cfg = saveConfig(cfg);
    const extras = { action: 'remove', removedSeconds: Math.abs(Math.round(deltaMs / 1000)), source };
    broadcast(overlayClients, cfg, extras);
    notifyRenderer(getWin(), cfg, extras);
    return { success: true, config: cfg };
  }

  function resetTimer(overlayClients, getWin, opts = {}) {
    let cfg = loadConfig();
    stopTick();
    cfg.timerState = 'idle';
    cfg.remainingMs = opts.durationMs != null ? Math.max(0, Number(opts.durationMs)) : cfg.startDurationMs;
    cfg.runAnchorMs = 0;
    cfg.runAnchorRemainingMs = cfg.remainingMs;
    cfg = saveConfig(cfg);
    broadcast(overlayClients, cfg, { action: 'reset' });
    notifyRenderer(getWin(), cfg, { action: 'reset' });
    return { success: true, config: cfg };
  }

  function setMultiplier(overlayClients, getWin, multiplier, durationMinutes = 60) {
    let cfg = loadConfig();
    const mult = Math.max(1, Number(multiplier) || 1);
    cfg.multiplier = mult;
    if (mult > 1) {
      const mins = Math.max(1, Number(durationMinutes) || 60);
      cfg.multiplierExpiresAtMs = Date.now() + mins * 60 * 1000;
    } else {
      cfg.multiplierExpiresAtMs = 0;
    }
    cfg = saveConfig(cfg);
    broadcast(overlayClients, cfg, { action: 'multiplier' });
    notifyRenderer(getWin(), cfg, { action: 'multiplier' });
    return { success: true, config: cfg };
  }

  function tryHandleEventSub(overlayClients, getWin, eventType, event) {
    let cfg = loadConfig();
    if (!cfg.enabled) return false;
    const baseSec = baseExtensionSecondsForEvent(eventType, event, cfg);
    if (baseSec <= 0) return false;
    const mult = getActiveMultiplier(cfg);
    const totalSec = Math.round(baseSec * mult);
    if (totalSec <= 0) return false;
    adjustTime(overlayClients, getWin, totalSec, `eventsub:${eventType}`);
    return true;
  }

  function resumeAfterBoot(overlayClients, getWin) {
    const cfg = loadConfig();
    if (cfg.timerState === 'running') {
      const synced = syncRunningClock(cfg);
      saveConfig(synced);
      ensureTick(overlayClients, getWin);
      broadcast(overlayClients, synced);
    }
    return cfg;
  }

  function getSubathonUrl(port) {
    return `http://localhost:${port || 8080}/subathon`;
  }

  function shutdown() {
    let cfg = loadConfig();
    if (cfg.timerState === 'running') {
      cfg = syncRunningClock(cfg);
      saveConfig(cfg);
    }
    stopTick();
  }

  return {
    loadConfig,
    saveConfig,
    syncRunningClock,
    buildBroadcast: (cfg, extras) => buildSubathonBroadcastData(cfg, extras),
    broadcast,
    startTimer,
    pauseTimer,
    resumeTimer,
    togglePause,
    adjustTime,
    resetTimer,
    setMultiplier,
    tryHandleEventSub,
    resumeAfterBoot,
    getSubathonUrl,
    shutdown,
    ensureTick,
    stopTick,
  };
}

module.exports = { createSubathonService };