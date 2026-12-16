'use strict';

const { EventEmitter } = require('events');
const { CHAT_GAMES_FEATURE } = require('./feature-meta');
const { createConfigStore } = require('./config');
const { normalizeChatMessage } = require('./message');
const { createTikTokLiveSession } = require('./tiktok-connection');
const { createTestModeInjector } = require('./test-mode');
const { createWordGameEngine } = require('./word-game');
const { getThirdPartyNoticeMarkdown } = require('./notices');

/**
 * Chat Games beta orchestrator.
 * When disabled, does nothing to Twitch/TikTok and ignores chat hooks.
 */
function createChatGamesService(deps) {
  const {
    configPath,
    getOverlayClients,
    getMainWindow,
    getOverlayPort,
    canUseChatGames,
    broadcastToAllRenderers,
    BrowserWindow: BrowserWindowDep,
  } = deps;

  const store = createConfigStore(configPath);
  const emitter = new EventEmitter();
  /** @type {import('./message').CombinedChatMessage[]} */
  let feed = [];
  let active = false;
  let overlayPopout = null;

  const tiktok = createTikTokLiveSession({
    fetchImpl: deps.fetchImpl,
    connectorModule: deps.connectorModule,
  });

  const testMode = createTestModeInjector();

  const wordGame = createWordGameEngine({
    getApiBaseUrl: () => store.load().apiBaseUrl,
    getRateLimitMs: () => store.load().wordGame.rateLimitMs,
    getTopN: () => store.load().wordGame.topGuessesShown,
    fetchImpl: deps.fetchImpl,
    prepareRoundRanks: deps.prepareRoundRanks,
    rankGuessRemote: deps.rankGuessRemote,
    onRoundReady: ({ nearWords }) => {
      testMode.setHintWords(nearWords);
    },
  });

  function featureLabel() {
    return store.load().featureDisplayName || CHAT_GAMES_FEATURE.displayName;
  }

  function pushFeed(msg) {
    const cfg = store.load();
    feed.push(msg);
    const max = cfg.wordGame.maxFeedMessages || 200;
    if (feed.length > max) feed = feed.slice(feed.length - max);
    emitChat(msg);
  }

  function emitChat(msg) {
    const payload = { type: 'chat', message: msg, feed: feed.slice(-40) };
    emitter.emit('chat', payload);
    notifyRenderers('chat-games-chat', payload);
    broadcastOverlay({ type: 'chatGamesChat', data: payload });
  }

  function notifyRenderers(channel, data) {
    if (typeof broadcastToAllRenderers === 'function') {
      broadcastToAllRenderers(channel, data);
      return;
    }
    const win = getMainWindow?.();
    if (win && !win.isDestroyed()) {
      try {
        win.webContents.send(channel, data);
      } catch {
        // ignore
      }
    }
  }

  function broadcastOverlay(payload) {
    const clients = (typeof getOverlayClients === 'function' && getOverlayClients()) || [];
    clients.forEach((client) => {
      if (client.readyState === 1) {
        try {
          client.send(JSON.stringify(payload));
        } catch {
          // ignore
        }
      }
    });
  }

  function emitStatus(extra = {}) {
    const status = getStatus();
    const payload = { ...status, ...extra };
    emitter.emit('status', payload);
    notifyRenderers('chat-games-status', payload);
    broadcastOverlay({ type: 'chatGamesStatus', data: payload });
    return payload;
  }

  function getStatus() {
    const cfg = store.load();
    return {
      featureId: CHAT_GAMES_FEATURE.id,
      featureDisplayName: featureLabel(),
      enabled: Boolean(cfg.enabled) && active,
      config: cfg,
      tiktok: tiktok.getState(),
      testMode: testMode.isRunning(),
      feedCount: feed.length,
      wordGame: wordGame.getState(),
      overlayUrl: getOverlayUrl(),
      thirdPartyNotice: getThirdPartyNoticeMarkdown(),
      proHook: {
        requiresPro: Boolean(cfg.requiresPro || CHAT_GAMES_FEATURE.requiresPro),
        // Placeholder for future billing — currently always allowed for friend beta.
        gated: false,
      },
    };
  }

  function getOverlayUrl() {
    const port = (typeof getOverlayPort === 'function' && getOverlayPort()) || 8080;
    return `http://127.0.0.1:${port}/chat-games`;
  }

  function proGate() {
    const cfg = store.load();
    const requires = Boolean(cfg.requiresPro || CHAT_GAMES_FEATURE.requiresPro);
    if (!requires) return { allowed: true };
    if (typeof canUseChatGames === 'function') {
      const gate = canUseChatGames();
      if (gate && gate.allowed === false) {
        return { allowed: false, error: gate.error || 'PRO_REQUIRED' };
      }
    }
    return { allowed: true };
  }

  async function ingestChat(msg) {
    if (!active) return;
    const normalized = normalizeChatMessage(msg);
    pushFeed(normalized);
    try {
      await wordGame.handleChatMessage(normalized);
    } catch (err) {
      console.warn('[ChatGames] guess handling failed:', err && err.message);
    }
  }

  /** Hook from existing Twitch chat path — no-op unless beta is on. */
  function onTwitchChatMessage({ user, message, badges, displayName }) {
    if (!active) return;
    void ingestChat({
      platform: 'twitch',
      user,
      displayName: displayName || user,
      message,
      badges,
      simulated: false,
    });
  }

  tiktok.on('chat', (msg) => {
    void ingestChat(msg);
  });
  tiktok.on('state', () => {
    if (active) emitStatus();
  });
  testMode.on('chat', (msg) => {
    void ingestChat(msg);
  });
  wordGame.on('update', (state) => {
    notifyRenderers('chat-games-word-game', state);
    broadcastOverlay({ type: 'chatGamesWordGame', data: state });
    emitStatus();
  });

  async function applyRuntimeFromConfig(cfg) {
    if (!cfg.enabled) {
      await stopRuntime();
      return emitStatus({ action: 'disabled' });
    }

    const gate = proGate();
    if (!gate.allowed) {
      await stopRuntime();
      return emitStatus({ action: 'pro-required', error: gate.error });
    }

    active = true;

    if (cfg.testMode) {
      testMode.start(cfg.testModeIntervalMs);
    } else {
      testMode.stop();
    }

    if (cfg.tiktokUsername) {
      // Connect to ANY public TikTok LIVE by username (read-only).
      void tiktok.connect(cfg.tiktokUsername, { apiBaseUrl: cfg.apiBaseUrl });
    } else {
      await tiktok.disconnect();
    }

    return emitStatus({ action: 'enabled' });
  }

  async function stopRuntime() {
    active = false;
    testMode.stop();
    await tiktok.disconnect();
    wordGame.endRound();
    feed = [];
  }

  function loadConfig() {
    return store.load();
  }

  async function saveConfig(patch) {
    const existing = store.load();
    const merged = store.save({ ...existing, ...patch });
    await applyRuntimeFromConfig(merged);
    return { success: true, config: merged, status: getStatus() };
  }

  async function startFromDisk() {
    const cfg = store.load();
    if (cfg.enabled) {
      await applyRuntimeFromConfig(cfg);
    }
    return getStatus();
  }

  async function control(payload = {}) {
    const action = String(payload.action || '');
    const cfg = store.load();

    switch (action) {
      case 'enable':
        return saveConfig({ enabled: true });
      case 'disable':
        return saveConfig({ enabled: false });
      case 'connect-tiktok': {
        const username = String(payload.username || cfg.tiktokUsername || '')
          .trim()
          .replace(/^@/, '');
        if (!cfg.enabled) return { success: false, error: `${featureLabel()} beta is off.` };
        if (!username) return { success: false, error: 'Enter a TikTok username.' };
        store.save({ ...cfg, tiktokUsername: username });
        active = true;
        const result = await tiktok.connect(username, { apiBaseUrl: store.load().apiBaseUrl });
        emitStatus();
        return { success: result.success, error: result.error, status: getStatus() };
      }
      case 'disconnect-tiktok':
        await tiktok.disconnect();
        emitStatus();
        return { success: true, status: getStatus() };
      case 'start-test-mode': {
        if (!cfg.enabled) return { success: false, error: `${featureLabel()} beta is off.` };
        const next = store.save({ ...cfg, testMode: true });
        active = true;
        testMode.start(next.testModeIntervalMs);
        emitStatus();
        return { success: true, status: getStatus() };
      }
      case 'stop-test-mode': {
        const next = store.save({ ...cfg, testMode: false });
        testMode.stop();
        emitStatus();
        return { success: true, config: next, status: getStatus() };
      }
      case 'inject-test-burst': {
        if (!cfg.enabled) return { success: false, error: `${featureLabel()} beta is off.` };
        active = true;
        testMode.inject('twitch', 'qa_twitch', 'hello QA');
        testMode.inject('tiktok', 'qa_tiktok', 'hello QA');
        testMode.inject('twitch', 'guesser1', 'banana');
        testMode.inject('tiktok', 'guesser2', 'ocean');
        testMode.inject('twitch', 'guesser3', 'castle');
        emitStatus();
        return { success: true, status: getStatus() };
      }
      case 'word-start': {
        if (!cfg.enabled) return { success: false, error: `${featureLabel()} beta is off.` };
        active = true;
        return wordGame.startRound({
          secretWord: payload.secretWord,
          allowLocalFallback: payload.allowLocalFallback !== false,
        });
      }
      case 'word-skip':
        if (!cfg.enabled) return { success: false, error: `${featureLabel()} beta is off.` };
        return wordGame.skipRound();
      case 'word-reveal':
        return wordGame.revealRound();
      case 'word-end':
        return wordGame.endRound();
      case 'open-overlay-window':
        return openOverlayWindow();
      case 'get-status':
        return { success: true, status: getStatus() };
      default:
        return { success: false, error: `Unknown action: ${action}` };
    }
  }

  function resolveBrowserWindow() {
    if (BrowserWindowDep) return BrowserWindowDep;
    try {
      return require('electron').BrowserWindow;
    } catch {
      return null;
    }
  }

  function openOverlayWindow() {
    try {
      const BrowserWindow = resolveBrowserWindow();
      if (!BrowserWindow) {
        return { success: false, error: 'Overlay popout requires Electron BrowserWindow' };
      }
      if (overlayPopout && !overlayPopout.isDestroyed()) {
        overlayPopout.focus();
        return { success: true, url: getOverlayUrl() };
      }
      overlayPopout = new BrowserWindow({
        width: 480,
        height: 720,
        title: `${featureLabel()} Overlay`,
        autoHideMenuBar: true,
        webPreferences: {
          nodeIntegration: false,
          contextIsolation: true,
        },
      });
      overlayPopout.on('closed', () => {
        overlayPopout = null;
      });
      void overlayPopout.loadURL(getOverlayUrl());
      return { success: true, url: getOverlayUrl() };
    } catch (err) {
      return { success: false, error: err.message || 'Could not open overlay window' };
    }
  }

  function getFeed(limit = 80) {
    const n = Math.max(1, Math.min(200, Number(limit) || 80));
    return feed.slice(-n);
  }

  async function shutdown() {
    await stopRuntime();
    if (overlayPopout && !overlayPopout.isDestroyed()) {
      try {
        overlayPopout.close();
      } catch {
        // ignore
      }
    }
  }

  return {
    featureMeta: CHAT_GAMES_FEATURE,
    loadConfig,
    saveConfig,
    startFromDisk,
    control,
    getStatus,
    getFeed,
    getOverlayUrl,
    onTwitchChatMessage,
    openOverlayWindow,
    shutdown,
    // test hooks
    _ingestChat: ingestChat,
    _wordGame: wordGame,
    _testMode: testMode,
    _tiktok: tiktok,
  };
}

module.exports = { createChatGamesService };
