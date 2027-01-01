'use strict';

const path = require('path');
const { BrowserWindow, ipcMain } = require('electron');
const {
  readPromisesRecapFromPreferences,
  writePromisesRecapToPreferences,
  ensurePromisesRecapDirs,
  ESTIMATED_COST_HINT,
} = require('./promises-recap/config');
const { buildCandidateSnippets } = require('./promises-recap/candidates');
const { buildLocalRecap } = require('./promises-recap/local-recap');
const { buildAiRecap } = require('./promises-recap/ai-recap');
const {
  listRecaps,
  saveRecap,
  loadRecap,
  saveSessionTranscript,
  deleteSessionTranscript,
  purgeSessionTranscripts,
} = require('./promises-recap/storage');
const {
  transcribeFloat32,
  resetTranscriberCache,
  getLastModelLoadStats,
  modelCacheDir,
} = require('./promises-recap/local-stt');
const fs = require('fs');
const { fetchLatestVodId, vodTimestampUrl } = require('./promises-recap/twitch-vod');
const { postDiscordWebhook, formatRecapMarkdown } = require('./promises-recap/discord-export');

function createPromisesRecapService(deps) {
  const {
    app,
    getStoredPreferences,
    saveStoredPreferences,
    getMainWindow,
    broadcastToAllRenderers,
    queryStreamIsLive,
    getTwitchHelix,
    getDiscordWebhook,
    AIConfigManager,
    getRavenSpeaking,
  } = deps;

  const userDataPath = app.getPath('userData');
  ensurePromisesRecapDirs(userDataPath);

  let session = null;
  let micWindow = null;
  let recapWindow = null;
  let sttQueue = Promise.resolve();
  let ravenSpeaking = false;
  let testRavenSpeakingOverride = null;
  let lastSttError = null;
  let forceSttOfflineTest = false;
  let testInjectWavOverride = null;
  const sttMetrics = {
    jobs: 0,
    transcribeMsTotal: 0,
    audioMsTotal: 0,
    peakRssDeltaMax: 0,
    errors: [],
  };

  function getConfig() {
    return readPromisesRecapFromPreferences(getStoredPreferences);
  }

  function patchConfig(patch) {
    return writePromisesRecapToPreferences(getStoredPreferences, saveStoredPreferences, patch);
  }

  function broadcastState(extra = {}) {
    const payload = {
      enabled: getConfig().enabled,
      listening:
        getConfig().enabled &&
        !getConfig().paused &&
        !getConfig().muted &&
        !!session?.active &&
        !ravenSpeaking,
      paused: getConfig().paused,
      muted: getConfig().muted,
      streamLive: session?.active || false,
      ...extra,
    };
    broadcastToAllRenderers('promises-recap-state', payload);
  }

  function ensureMicCaptureWindow() {
    const cfg = getConfig();
    if (!cfg.enabled || cfg.muted) {
      if (micWindow && !micWindow.isDestroyed()) {
        micWindow.close();
        micWindow = null;
      }
      return;
    }
    if (micWindow && !micWindow.isDestroyed()) return;
    micWindow = new BrowserWindow({
      show: false,
      width: 240,
      height: 120,
      webPreferences: {
        nodeIntegration: false,
        contextIsolation: true,
        preload: path.join(__dirname, '..', 'preload-promises-mic.js'),
        sandbox: false,
      },
    });
    micWindow.loadFile(path.join(__dirname, '..', 'public', 'promises-mic-capture.html'));
    micWindow.on('closed', () => {
      micWindow = null;
    });
  }

  function sendMicConfig() {
    if (!micWindow || micWindow.isDestroyed()) return;
    const cfg = getConfig();
    const injectWavPath =
      testInjectWavOverride || process.env.VD_PROMISES_INJECT_WAV || '';
    micWindow.webContents.send('promises-mic-config', {
      deviceId: cfg.micDeviceId || '',
      active: cfg.enabled && !cfg.paused && !cfg.muted && !!session?.active && !ravenSpeaking,
      injectWavPath,
    });
  }

  function beginSession() {
    const now = Date.now();
    session = {
      id: `sess-${now}`,
      startedAt: now,
      active: true,
      chunks: [],
    };
    broadcastState();
    ensureMicCaptureWindow();
    sendMicConfig();
  }

  function endSession() {
    if (!session) return null;
    session.active = false;
    const snap = { ...session };
    session = null;
    sendMicConfig();
    broadcastState();
    return snap;
  }

  function ingestTranscriptChunk(text, meta = {}) {
    if (!session?.active) return;
    const cfg = getConfig();
    if (!cfg.enabled || cfg.paused || cfg.muted) return;
    const t = meta.t != null ? meta.t : Date.now();
    const streamOffsetMs =
      meta.streamOffsetMs != null
        ? meta.streamOffsetMs
        : session.startedAt
          ? Math.max(0, t - session.startedAt)
          : null;
    const line = String(text || '').trim();
    if (!line) return;
    session.chunks.push({ t, text: line, streamOffsetMs });
  }

  function queueSttJob(jobFn) {
    sttQueue = sttQueue
      .then(() => jobFn())
      .catch((err) => {
        console.warn('[promises-recap] STT job failed:', err && err.message);
      });
    return sttQueue;
  }

  async function onMicPcmChunk(payload) {
    if (!session?.active) return;
    const cfg = getConfig();
    if (!cfg.enabled || cfg.paused || cfg.muted || ravenSpeaking) return;
    const floats = payload?.samples;
    if (!floats || !floats.length) return;
    const audio = Float32Array.from(floats);
    const audioMs = (audio.length / 16000) * 1000;
    await queueSttJob(async () => {
      const forceOffline =
        forceSttOfflineTest || process.env.VD_PROMISES_STT_OFFLINE === '1';
      const result = await transcribeFloat32(audio, {
        userDataPath,
        modelSize: cfg.modelSize,
        forceOffline,
      });
      sttMetrics.jobs += 1;
      sttMetrics.audioMsTotal += audioMs;
      if (result.transcribeMs) sttMetrics.transcribeMsTotal += result.transcribeMs;
      if (result.peakRssDelta && result.peakRssDelta > sttMetrics.peakRssDeltaMax) {
        sttMetrics.peakRssDeltaMax = result.peakRssDelta;
      }
      if (!result.ok) {
        lastSttError = result.friendly || result.error;
        sttMetrics.errors.push(result.error || 'unknown');
        broadcastToAllRenderers('promises-recap-error', {
          message: lastSttError,
          at: Date.now(),
        });
        return;
      }
      if (result.text) {
        ingestTranscriptChunk(result.text, {
          t: payload.t || Date.now(),
          streamOffsetMs: payload.streamOffsetMs,
        });
      }
    });
  }

  function flushSttQueue() {
    return sttQueue;
  }

  function resetSttMetrics() {
    sttMetrics.jobs = 0;
    sttMetrics.transcribeMsTotal = 0;
    sttMetrics.audioMsTotal = 0;
    sttMetrics.peakRssDeltaMax = 0;
    sttMetrics.errors = [];
    lastSttError = null;
  }

  async function buildRecapFromSession(sess, { manual = false } = {}) {
    const snippets = buildCandidateSnippets(sess.chunks || []);
    let items = [];
    let meta = { source: 'local', manual };
    const configManager = AIConfigManager ? new AIConfigManager() : null;
    const ai = await buildAiRecap({ snippets, configManager });
    if (ai.ok && ai.items?.length) {
      items = ai.items;
      meta = { source: 'ai', provider: ai.provider, model: ai.model, manual };
    } else {
      const local = buildLocalRecap({ snippets });
      items = local.items;
      meta = { source: local.source, manual, aiError: ai.error };
    }

    const helix = typeof getTwitchHelix === 'function' ? getTwitchHelix() : null;
    let vod = null;
    if (helix) {
      vod = await fetchLatestVodId({ ...helix, fetchImpl: global.fetch });
    }
    const vodId = vod?.id || null;
    for (const it of items) {
      it.vodUrl = vodTimestampUrl(vodId, it.streamOffsetMs);
    }

    const recap = saveRecap(userDataPath, {
      sessionId: sess.id,
      streamStartedAt: sess.startedAt,
      streamEndedAt: Date.now(),
      items,
      meta,
      vodId,
      vodPageUrl: vod?.url || null,
    });

    const retention = getConfig().retention;
    if (retention === 'after_recap') {
      deleteSessionTranscript(userDataPath, sess.id);
    } else {
      saveSessionTranscript(userDataPath, sess.id, sess.chunks);
    }

    return recap;
  }

  async function onStreamOffline() {
    const sess = endSession();
    if (!sess || !getConfig().enabled) return null;
    if (!sess.chunks.length) return null;
    const recap = await buildRecapFromSession(sess);
    openRecapWindow(recap.id);
    broadcastToAllRenderers('promises-recap-ready', { recapId: recap.id });
    return recap;
  }

  async function manualBuildRecap() {
    await flushSttQueue();
    const active = session;
    if (active?.active) {
      const copy = { ...active, chunks: [...active.chunks] };
      endSession();
      if (!copy.chunks.length) return { ok: false, error: 'no_transcript' };
      const recap = await buildRecapFromSession(copy, { manual: true });
      openRecapWindow(recap.id);
      return { ok: true, recap };
    }
    return { ok: false, error: 'no_active_session' };
  }

  function openRecapWindow(recapId) {
    if (recapWindow && !recapWindow.isDestroyed()) {
      recapWindow.focus();
      recapWindow.webContents.send('promises-recap-load', { recapId });
      return;
    }
    recapWindow = new BrowserWindow({
      width: 720,
      height: 640,
      minWidth: 480,
      minHeight: 400,
      title: 'Stream Promises Recap',
      webPreferences: {
        nodeIntegration: false,
        contextIsolation: true,
        preload: path.join(__dirname, '..', 'preload-promises-recap.js'),
      },
    });
    recapWindow.loadFile(path.join(__dirname, '..', 'public', 'promises-recap-window.html'), {
      query: { recapId: recapId || '' },
    });
    recapWindow.on('closed', () => {
      recapWindow = null;
    });
  }

  function onStreamLiveTransition() {
    if (!getConfig().enabled) return;
    beginSession();
    const latest = listRecaps(userDataPath)[0];
    if (latest?.items?.length) {
      const unchecked = latest.items.filter((i) => !i.checked);
      if (unchecked.length) {
        broadcastToAllRenderers('promises-recap-carryover', {
          items: unchecked,
          fromRecapId: latest.id,
        });
      }
    }
  }

  function registerIpc() {
    ipcMain.handle('promises-recap-get-config', async () => {
      return { ...getConfig(), costHint: ESTIMATED_COST_HINT };
    });
    ipcMain.handle('promises-recap-set-config', async (_e, patch) => {
      const next = patchConfig(patch || {});
      if (next.enabled) ensureMicCaptureWindow();
      else if (micWindow && !micWindow.isDestroyed()) micWindow.close();
      sendMicConfig();
      broadcastState();
      return next;
    });
    ipcMain.handle('promises-recap-list', async () => listRecaps(userDataPath));
    ipcMain.handle('promises-recap-get', async (_e, id) => loadRecap(userDataPath, id));
    ipcMain.handle('promises-recap-save', async (_e, recap) =>
      saveRecap(userDataPath, recap || {}),
    );
    ipcMain.handle('promises-recap-build-now', async () => manualBuildRecap());
    ipcMain.handle('promises-recap-open', async (_e, id) => {
      openRecapWindow(id);
      return { ok: true };
    });
    ipcMain.handle('promises-recap-open-latest', async () => {
      const latest = listRecaps(userDataPath)[0];
      if (latest) openRecapWindow(latest.id);
      return { ok: !!latest, id: latest?.id };
    });
    ipcMain.handle('promises-recap-export-discord', async (_e, { recapId }) => {
      const recap = loadRecap(userDataPath, recapId);
      if (!recap) return { ok: false, error: 'not_found' };
      const url =
        typeof getDiscordWebhook === 'function' ? String(getDiscordWebhook() || '').trim() : '';
      if (!url) return { ok: false, error: 'no_webhook' };
      const md = formatRecapMarkdown(recap);
      return postDiscordWebhook(url, md);
    });
    ipcMain.handle('promises-recap-ingest-test', async (_e, chunks) => {
      beginSession();
      for (const c of chunks || []) ingestTranscriptChunk(c.text, c);
      const sess = endSession();
      if (!sess) return { ok: false };
      return buildRecapFromSession(sess, { manual: true });
    });
    ipcMain.on('promises-mic-pcm-chunk', (_e, payload) => {
      void onMicPcmChunk(payload);
    });
    ipcMain.on('promises-mic-ready', () => sendMicConfig());
    ipcMain.on('promises-mic-inject-done', (_e, payload) => {
      const msg = payload || {};
      broadcastToAllRenderers('promises-mic-inject-done', msg);
      const main = getMainWindow();
      if (main && !main.isDestroyed()) {
        try {
          main.webContents.send('promises-mic-inject-done', msg);
        } catch {
          /* ignore */
        }
      }
    });
    ipcMain.handle('promises-recap-e2e-set-inject-wav', async (_e, wavPath) => {
      testInjectWavOverride = wavPath ? String(wavPath) : null;
      sendMicConfig();
      return { ok: true, path: testInjectWavOverride };
    });
    ipcMain.handle('promises-recap-get-inject-wav', async () => {
      const p = testInjectWavOverride || process.env.VD_PROMISES_INJECT_WAV;
      if (!p || !fs.existsSync(p)) return { ok: false, error: 'missing_inject_wav' };
      const buf = fs.readFileSync(p);
      return { ok: true, data: buf, byteLength: buf.length };
    });
    ipcMain.handle('promises-recap-e2e-diagnostics', async () => {
      const sess = session;
      return {
        ok: true,
        sessionActive: !!sess?.active,
        chunkCount: sess?.chunks?.length || 0,
        chunks: sess?.chunks || [],
        sttMetrics: { ...sttMetrics },
        modelLoad: getLastModelLoadStats(),
        lastSttError,
        ravenSpeaking,
        config: getConfig(),
      };
    });
    ipcMain.handle('promises-recap-e2e-flush-stt', async () => {
      await flushSttQueue();
      return { ok: true, sttMetrics: { ...sttMetrics } };
    });
    ipcMain.handle('promises-recap-e2e-reset-models', async () => {
      resetTranscriberCache();
      return { ok: true };
    });
    ipcMain.handle('promises-recap-e2e-set-raven-speaking', async (_e, speaking) => {
      testRavenSpeakingOverride = speaking == null ? null : !!speaking;
      tickRavenSpeaking();
      return { ok: true, ravenSpeaking };
    });
    ipcMain.handle('promises-recap-e2e-session-transcript-path', async (_e, sessionId) => {
      const p = path.join(
        userDataPath,
        'promises-recap',
        'sessions',
        `${sessionId}.json`,
      );
      return { exists: fs.existsSync(p), path: p };
    });
    ipcMain.handle('promises-recap-e2e-set-stt-offline', async (_e, offline) => {
      forceSttOfflineTest = !!offline;
      return { ok: true, offline: forceSttOfflineTest };
    });
    ipcMain.handle('promises-recap-e2e-send-pcm-chunk', async (_e, payload) => {
      await onMicPcmChunk(payload || {});
      return { ok: true };
    });
    ipcMain.handle('promises-recap-e2e-begin-session', async () => {
      patchConfig({ enabled: true, paused: false, muted: false });
      beginSession();
      ensureMicCaptureWindow();
      sendMicConfig();
      return { ok: true, sessionId: session?.id };
    });
    ipcMain.handle('promises-recap-e2e-end-and-recap', async () => {
      return manualBuildRecap();
    });
    ipcMain.handle('promises-recap-e2e-clear-model-cache', async () => {
      const dir = modelCacheDir(userDataPath);
      if (fs.existsSync(dir)) {
        fs.rmSync(dir, { recursive: true, force: true });
      }
      resetTranscriberCache();
      ensurePromisesRecapDirs(userDataPath);
      return { ok: true };
    });
  }

  function tickRavenSpeaking() {
    if (testRavenSpeakingOverride != null) {
      const next = testRavenSpeakingOverride;
      if (next !== ravenSpeaking) {
        ravenSpeaking = next;
        sendMicConfig();
        broadcastState();
      }
      return;
    }
    if (typeof getRavenSpeaking === 'function') {
      const next = !!getRavenSpeaking();
      if (next !== ravenSpeaking) {
        ravenSpeaking = next;
        sendMicConfig();
        broadcastState();
      }
    }
  }

  let ravenPoll = null;
  function start() {
    registerIpc();
    purgeSessionTranscripts(userDataPath, getConfig().retention);
    ravenPoll = setInterval(tickRavenSpeaking, 1500);
  }

  function stop() {
    if (ravenPoll) clearInterval(ravenPoll);
    if (micWindow && !micWindow.isDestroyed()) micWindow.close();
  }

  return {
    start,
    stop,
    getConfig,
    patchConfig,
    onStreamLiveTransition,
    onStreamOffline,
    beginSession,
    endSession,
    ingestTranscriptChunk,
    buildRecapFromSession,
    openRecapWindow,
    broadcastState,
    flushSttQueue,
    resetSttMetrics,
    getSttMetrics: () => ({ ...sttMetrics }),
    /** @internal */
    _session: () => session,
  };
}

module.exports = { createPromisesRecapService };