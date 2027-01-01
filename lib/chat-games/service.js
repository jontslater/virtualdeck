'use strict';

const path = require('path');
const { EventEmitter } = require('events');
const { CHAT_GAMES_FEATURE } = require('./feature-meta');
const { createConfigStore } = require('./config');
const { normalizeChatMessage, extractJoinCommand } = require('./message');
const { createTikTokLiveSession } = require('./tiktok-connection');
const { createYouTubeLiveSession } = require('./youtube-connection');
const { createGuessStream } = require('./guess-stream');
const { createTestModeInjector } = require('./test-mode');
const { createWordGameEngine } = require('./word-game');
const { createLeaderboardStore } = require('./leaderboard');
const { getThirdPartyNoticeMarkdown } = require('./notices');
const { friendlyTikTokError } = require('./friendly-errors');
const { normalizeChatOverlayStyle, CHAT_OVERLAY_STYLES } = require('./overlay-styles');
const { createGameHost } = require('./game-host');
const { normalizeGameId } = require('./game-catalog');

/**
 * Chat Games beta orchestrator.
 * When disabled, does nothing to Twitch/TikTok/YouTube and ignores chat hooks.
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
    getTwitchConnected,
    openExternal,
  } = deps;

  const store = createConfigStore(configPath);
  const overlayBrand = deps.overlayBrand || {};
  const emitter = new EventEmitter();
  /** @type {import('./message').CombinedChatMessage[]} */
  let feed = [];
  let active = false;
  /** @type {Record<string, any>} */
  const overlayPopouts = {};
  /** Optional roster for games that use !join (platform-aware). */
  const joinRoster = new Map();
  const guessStream = createGuessStream();
  const seenIds = new Set();
  // Auto-connect once per enable so unrelated setting changes don't undo a manual disconnect.
  let youtubeAutoConnectTried = false;

  const leaderboardPath =
    deps.leaderboardPath ||
    (configPath ? path.join(path.dirname(configPath), 'chat-games-leaderboard.json') : null);
  const leaderboard = createLeaderboardStore(leaderboardPath);

  const youtubeTokenPath =
    deps.youtubeTokenPath ||
    (configPath ? path.join(path.dirname(configPath), 'chat-games-youtube.json') : null);

  const tiktok = createTikTokLiveSession({
    fetchImpl: deps.fetchImpl,
    connectorModule: deps.connectorModule,
  });

  const youtube = createYouTubeLiveSession({
    tokenPath: youtubeTokenPath,
    fetchImpl: deps.fetchImpl,
    openExternal,
    safeStorage: deps.safeStorage || null,
  });

  const testMode = createTestModeInjector();

  const wordGame = createWordGameEngine({
    getApiBaseUrl: () => store.load().apiBaseUrl,
    getRateLimitMs: () => store.load().wordGame.rateLimitMs,
    getTopN: () => store.load().wordGame.topGuessesShown,
    getRoundDurationSec: () => store.load().wordGame.roundDurationSec,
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

  function platformEnabled(platform) {
    const cfg = store.load();
    const flags = cfg.platforms || {};
    if (platform === 'tiktok') return flags.tiktok !== false;
    if (platform === 'youtube') return flags.youtube !== false;
    return flags.twitch !== false;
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

  function sanitizeTikTokState(raw) {
    const state = raw && typeof raw === 'object' ? { ...raw } : {};
    if (state.error) {
      state.error = friendlyTikTokError(state.error) || state.error;
    }
    return state;
  }

  function twitchStatus() {
    try {
      if (typeof getTwitchConnected === 'function') {
        const s = getTwitchConnected();
        if (s && typeof s === 'object') {
          return {
            status: s.connected ? 'connected' : s.status || 'idle',
            channel: s.channel || s.username || '',
            error: s.error || null,
          };
        }
        if (s === true) return { status: 'connected', channel: '', error: null };
      }
    } catch {
      /* ignore */
    }
    return { status: 'idle', channel: '', error: null };
  }

  function emitStatus(extra = {}) {
    const status = getStatus();
    const payload = { ...status, ...extra };
    emitter.emit('status', payload);
    notifyRenderers('chat-games-status', payload);
    broadcastOverlay({ type: 'chatGamesStatus', data: payload });
    return payload;
  }

  const gameHost = createGameHost({
    leaderboard,
    getWarningMs: () => (store.load().roundWarningSec || 10) * 1000,
    getRoundMs: () => (store.load().roundDurationSec || 90) * 1000,
    getGraceMs: () => (store.load().roundGraceSec || 15) * 1000,
    getPointsPerCorrect: () => store.load().pointsPerCorrect || 10,
    getYoutubePollDelayMs: () => {
      try {
        const st = youtube.getState && youtube.getState();
        return Math.max(8000, Number(st && st.lastPollDurationMs) || 8000);
      } catch { return 8000; }
    },
    getConnectedPlatforms: () => {
      const cfg = store.load();
      const out = [];
      if (cfg.platforms?.twitch !== false) out.push('twitch');
      if (cfg.platforms?.tiktok !== false && (tiktok.getState().status === 'connected' || cfg.testMode)) out.push('tiktok');
      if (cfg.platforms?.youtube !== false && (['connected','reconnecting'].includes(youtube.getState().status) || cfg.testMode)) out.push('youtube');
      if (!out.length) out.push('twitch');
      return out;
    },
    getRewardText: () => store.load().teamRewardText || '',
  });
  gameHost.setActiveGame(store.load().activeGameId);
  gameHost.setTeamMode(store.load().teamMode);
  gameHost.on('update', () => emitStatus());

  guessStream.on('guess', (guess) => {
    if (gameHost.getActiveGameId() === 'word-guess') return;
    try {
      const result = gameHost.handleGuess(guess);
      const active = gameHost.getPublicState().active || {};
      const kind = (active.overlay && active.overlay.kind) || active.id;
      const maskKinds = new Set(['unscramble', 'emoji-riddles', 'finish-sentence', 'trivia']);
      if (result && result.accepted && result.correct && active.hideAnswers && maskKinds.has(kind)) {
        // Mask correct answer text in combined chat until reveal.
        for (let i = feed.length - 1; i >= 0; i -= 1) {
          if (feed[i].userKey === guess.userKey && (feed[i].message === guess.text || feed[i].message === guess.original)) {
            feed[i] = { ...feed[i], message: '★★★', _masked: true, _correctPending: true };
            emitChat(feed[i]);
            break;
          }
        }
      }
      if (active.status === 'revealed') emitLeaderboard();
    } catch (err) {
      console.warn('[ChatGames] gameHost guess failed:', err && err.message);
    }
  });





  function emitLeaderboard() {
    const snap = leaderboard.getSnapshot();
    notifyRenderers('chat-games-leaderboard', snap);
    broadcastOverlay({ type: 'chatGamesLeaderboard', data: snap });
    return snap;
  }

  function getStatus() {
    const cfg = store.load();
    return {
      featureId: CHAT_GAMES_FEATURE.id,
      featureDisplayName: featureLabel(),
      enabled: Boolean(cfg.enabled) && active,
      config: cfg,
      platforms: {
        twitch: {
          ...twitchStatus(),
          enabled: platformEnabled('twitch'),
        },
        tiktok: {
          ...sanitizeTikTokState(tiktok.getState()),
          enabled: platformEnabled('tiktok'),
        },
        youtube: {
          ...youtube.getState(),
          enabled: platformEnabled('youtube'),
          credentials: youtube.getPublicCreds(),
        },
      },
      // Back-compat fields used by existing panel/overlay code
      tiktok: sanitizeTikTokState(tiktok.getState()),
      youtube: youtube.getState(),
      youtubeCredentials: youtube.getPublicCreds(),
      testMode: testMode.isRunning(),
      feedCount: feed.length,
      wordGame: wordGame.getState(),
      leaderboard: leaderboard.getSnapshot(),
      overlayUrl: getOverlayUrl(),
      wordGuessOverlayUrl: getWordGuessOverlayUrl(),
      leaderboardOverlayUrl: getLeaderboardOverlayUrl(),
      combinedChatOverlayUrl: getCombinedChatOverlayUrl(),
      sceneOverlayUrl: getSceneOverlayUrl(),
      overlayStyle: normalizeChatOverlayStyle(cfg.overlayStyle),
      overlayColors: cfg.overlayColors,
      overlayBrand,
      activeGameId: gameHost.getActiveGameId(),
      teamMode: gameHost.getTeamMode(),
      games: gameHost.getPublicState(),
      overlayStyles: CHAT_OVERLAY_STYLES.map((s) => ({
        ...s,
        label: s.id === 'clean' && overlayBrand.cleanLabel ? overlayBrand.cleanLabel : s.label,
      })),
      thirdPartyNotice: getThirdPartyNoticeMarkdown(),
      proHook: {
        requiresPro: Boolean(cfg.requiresPro || CHAT_GAMES_FEATURE.requiresPro),
        gated: false,
      },
    };
  }

  function overlayBase() {
    const port = (typeof getOverlayPort === 'function' && getOverlayPort()) || 8080;
    return `http://127.0.0.1:${port}`;
  }

  // Default URLs follow the Settings picker live; append ?style=<id> to pin one.
  function styleSuffix() {
    return '';
  }

  function getWordGuessOverlayUrl() {
    return `${overlayBase()}/chat-games${styleSuffix()}`;
  }

  function getLeaderboardOverlayUrl() {
    return `${overlayBase()}/leaderboard${styleSuffix()}`;
  }

  function getCombinedChatOverlayUrl() {
    return `${overlayBase()}/combined-chat${styleSuffix()}`;
  }

  function getSceneOverlayUrl() {
    return `${overlayBase()}/chat-games-scene${styleSuffix()}`;
  }

  /** @deprecated Prefer getWordGuessOverlayUrl — kept for older IPC callers. */
  function getOverlayUrl() {
    return getWordGuessOverlayUrl();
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
    if (!platformEnabled(normalized.platform)) return;
    const dedupeId = `${normalized.platform}:${normalized.id}`;
    if (seenIds.has(dedupeId)) return;
    seenIds.add(dedupeId);
    if (seenIds.size > 2000) seenIds.delete(seenIds.values().next().value);

    emitter.emit('message', normalized);
    const synthetic = normalized.gift && normalized.message === `[${normalized.gift.type}]`;
    if (!synthetic) guessStream.handle(normalized);

    // Optional !join for roster-style games (Word Guess ignores commands).
    const join = extractJoinCommand(normalized.message);
    if (join) {
      joinRoster.set(normalized.userKey, {
        ...normalized,
        joinedAt: Date.now(),
        arg: join.arg,
      });
      pushFeed(normalized);
      notifyRenderers('chat-games-join', { user: normalized, rosterSize: joinRoster.size });
      return;
    }

    pushFeed(normalized);
    try {
      if (gameHost.getActiveGameId() === 'word-guess') {
        const roundId = wordGame.getState().id;
        const result = await wordGame.handleChatMessage(normalized);
        if (result && result.accepted && result.entry) {
          const tagged = { ...normalized, guess: { rank: result.entry.rank, won: Boolean(result.won), roundId } };
          feed = feed.map((m) => (m === normalized ? tagged : m));
          emitChat(tagged);
        }
        if (result && result.won && result.entry) {
          leaderboard.recordWin({
            platform: result.entry.platform,
            user: result.entry.user,
            displayName: result.entry.displayName,
            points: store.load().pointsPerCorrect || 10,
            gameId: 'word-guess',
          });
          emitLeaderboard();
        }
      }
      // Other games consume guessStream 'guess' events (wired below).
    } catch (err) {
      console.warn('[ChatGames] guess handling failed:', err && err.message);
    }
  }

  /** Hook from existing Twitch chat path — no-op unless beta is on. */
  function onTwitchChatMessage({ id, timestamp, user, message, badges, displayName, gift }) {
    if (!active) return;
    void ingestChat({
      id,
      timestamp,
      gift,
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
  youtube.on('chat', (msg) => {
    void ingestChat(msg);
  });
  youtube.on('state', () => {
    if (active) emitStatus();
  });
  testMode.on('chat', (msg) => {
    void ingestChat(msg);
  });
  wordGame.on('update', (state) => {
    const payload = { ...state, leaderboard: leaderboard.getSnapshot() };
    notifyRenderers('chat-games-word-game', payload);
    broadcastOverlay({ type: 'chatGamesWordGame', data: payload });
    if (state.action !== 'tick') emitStatus();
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

    if (cfg.platforms?.tiktok !== false && cfg.tiktokUsername) {
      void tiktok.connect(cfg.tiktokUsername, { apiBaseUrl: cfg.apiBaseUrl });
    } else {
      await tiktok.disconnect();
    }

    if (cfg.platforms?.youtube !== false) {
      const ytCreds = youtube.getPublicCreds();
      const ytBusy = ['connecting', 'connected', 'reconnecting'].includes(youtube.getState().status);
      if (!youtubeAutoConnectTried && !ytBusy && (ytCreds.hasRefreshToken || (ytCreds.hasApiKey && cfg.youtubeVideoUrl))) {
        void youtube.connect({ videoUrl: cfg.youtubeVideoUrl });
      }
      youtubeAutoConnectTried = true;
    } else {
      youtubeAutoConnectTried = false;
      await youtube.disconnect();
    }

    return emitStatus({ action: 'enabled' });
  }

  async function stopRuntime() {
    active = false;
    youtubeAutoConnectTried = false;
    testMode.stop();
    await tiktok.disconnect();
    await youtube.disconnect();
    wordGame.endRound();
    gameHost.endAll();
    feed = [];
  }

  function loadConfig() {
    return store.load();
  }

  async function saveConfig(patch) {
    const existing = store.load();
    let nextPatch = { ...patch };
    if (patch && patch.wordGame && typeof patch.wordGame === 'object') {
      nextPatch = {
        ...patch,
        wordGame: { ...existing.wordGame, ...patch.wordGame },
      };
    }
    if (patch && patch.platforms && typeof patch.platforms === 'object') {
      nextPatch = {
        ...nextPatch,
        platforms: { ...existing.platforms, ...patch.platforms },
      };
    }
    const merged = store.save({ ...existing, ...nextPatch });
    const keys = Object.keys(nextPatch);
    if (Object.prototype.hasOwnProperty.call(nextPatch, 'activeGameId')) gameHost.setActiveGame(merged.activeGameId);
    if (Object.prototype.hasOwnProperty.call(nextPatch, 'teamMode')) gameHost.setTeamMode(merged.teamMode);
    if (keys.length && keys.every((k) => ['overlayStyle','overlayColors','activeGameId','teamMode','teamRewardText','roundWarningSec','roundDurationSec','roundGraceSec','pointsPerCorrect'].includes(k))) {
      // Appearance only: leave live connections alone.
      emitStatus({ action: 'overlay-style' });
      return { success: true, config: merged, status: getStatus() };
    }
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
      case 'set-platforms':
        return saveConfig({ platforms: payload.platforms || {} });
      case 'connect-tiktok': {
        const username = String(payload.username || cfg.tiktokUsername || '')
          .trim()
          .replace(/^@/, '');
        if (!cfg.enabled) return { success: false, error: `${featureLabel()} beta is off.` };
        if (!username) return { success: false, error: 'Enter a TikTok username.' };
        store.save({
          ...cfg,
          tiktokUsername: username,
          platforms: { ...cfg.platforms, tiktok: true },
        });
        active = true;
        const result = await tiktok.connect(username, { apiBaseUrl: store.load().apiBaseUrl });
        emitStatus();
        const err = result.error ? friendlyTikTokError(result.error) || result.error : undefined;
        return { success: result.success, error: err, status: getStatus() };
      }
      case 'disconnect-tiktok':
        await tiktok.disconnect();
        emitStatus();
        return { success: true, status: getStatus() };
      case 'youtube-save-credentials': {
        const saved = await youtube.saveCredentials({
          clientId: payload.clientId,
          clientSecret: payload.clientSecret,
          apiKey: payload.apiKey,
        });
        emitStatus();
        return { success: true, ...saved, status: getStatus() };
      }
      case 'youtube-oauth': {
        if (!cfg.enabled) return { success: false, error: `${featureLabel()} beta is off.` };
        const result = await youtube.beginOAuth({ openExternal });
        emitStatus();
        return { success: Boolean(result.ok || result.success), error: result.error, status: getStatus() };
      }
      case 'youtube-sign-out':
        youtube.signOut();
        emitStatus();
        return { success: true, status: getStatus() };
      case 'connect-youtube': {
        if (!cfg.enabled) return { success: false, error: `${featureLabel()} beta is off.` };
        const videoUrl = String(
          payload.videoUrl != null ? payload.videoUrl : cfg.youtubeVideoUrl || '',
        ).trim();
        store.save({
          ...cfg,
          youtubeVideoUrl: videoUrl,
          platforms: { ...cfg.platforms, youtube: true },
        });
        active = true;
        youtubeAutoConnectTried = true;
        const result = await youtube.connect({ videoUrl });
        emitStatus();
        return { success: result.success, error: result.error, status: getStatus() };
      }
      case 'disconnect-youtube':
        await youtube.disconnect();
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
        testMode.inject('youtube', 'qa_youtube', 'hello QA');
        testMode.inject('twitch', 'guesser1', 'banana');
        testMode.inject('tiktok', 'guesser2', 'ocean');
        testMode.inject('youtube', 'guesser3', 'castle');
        emitStatus();
        return { success: true, status: getStatus() };
      }
      case 'word-start': {
        if (!cfg.enabled) return { success: false, error: `${featureLabel()} beta is off.` };
        active = true;
        store.save({ ...store.load(), activeGameId: 'word-guess' });
        gameHost.setActiveGame('word-guess');
        if (payload.durationSec != null) {
          store.save({
            ...cfg,
            wordGame: { ...cfg.wordGame, roundDurationSec: Number(payload.durationSec) },
          });
        }
        return wordGame.startRound({
          secretWord: payload.secretWord,
          durationSec: payload.durationSec,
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
      case 'reset-leaderboard': {
        leaderboard.reset();
        emitLeaderboard();
        emitStatus();
        return { success: true, status: getStatus() };
      }
      case 'set-round-duration': {
        const sec = Number(payload.durationSec);
        const next = store.save({
          ...cfg,
          wordGame: { ...cfg.wordGame, roundDurationSec: sec },
        });
        emitStatus();
        return { success: true, config: next, status: getStatus() };
      }
      case 'set-game': {
        const id = normalizeGameId(payload.gameId);
        store.save({ ...cfg, activeGameId: id });
        if (id !== 'word-guess') wordGame.endRound();
        gameHost.setActiveGame(id);
        emitStatus();
        return { success: true, status: getStatus() };
      }
      case 'set-team-mode': {
        store.save({
          ...cfg,
          teamMode: payload.teamMode,
          teamRewardText: payload.rewardText != null ? String(payload.rewardText).slice(0, 120) : cfg.teamRewardText,
        });
        gameHost.setTeamMode(payload.teamMode);
        emitStatus();
        return { success: true, status: getStatus() };
      }
      case 'game-start':
      case 'game-skip':
      case 'game-reveal':
      case 'game-end':
      case 'favorites-build':
      case 'favorites-vee-guesses':
      case 'finish-favorites':
      case 'call-it-lock':
      case 'call-it-mark': {
        if (!cfg.enabled) return { success: false, error: `${featureLabel()} beta is off.` };
        active = true;
        const result = await gameHost.control(action, payload);
        if (action === 'game-start' || action === 'game-skip') {
          const hints = gameHost.getTestHints?.();
          if (hints) testMode.setGameHints(hints);
          else testMode.setGameHints(null);
        }
        if (action === 'game-end') testMode.setGameHints(null);
        emitStatus();
        emitLeaderboard();
        return { ...result, status: getStatus() };
      }
      case 'open-overlay-window':
        return openOverlayWindow('word-guess');
      case 'open-word-guess-overlay':
        return openOverlayWindow('word-guess');
      case 'open-leaderboard-overlay':
        return openOverlayWindow('leaderboard');
      case 'open-combined-chat-overlay':
        return openOverlayWindow('combined-chat');
      case 'open-scene-overlay':
        return openOverlayWindow('scene');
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

  function openOverlayWindow(kind = 'word-guess') {
    try {
      const BrowserWindow = resolveBrowserWindow();
      if (!BrowserWindow) {
        return { success: false, error: 'Overlay popout requires Electron BrowserWindow' };
      }
      const specs = {
        'word-guess': {
          key: 'word-guess',
          url: getWordGuessOverlayUrl(),
          title: 'Word Guess Overlay',
          width: 760,
          height: 640,
        },
        leaderboard: {
          key: 'leaderboard',
          url: getLeaderboardOverlayUrl(),
          title: 'Leaderboard Overlay',
          width: 420,
          height: 640,
        },
        'combined-chat': {
          key: 'combined-chat',
          url: getCombinedChatOverlayUrl(),
          title: 'Combined Chat Overlay',
          width: 420,
          height: 720,
        },
        scene: {
          key: 'scene',
          url: getSceneOverlayUrl(),
          title: 'Chat Games Scene Overlay',
          width: 1280,
          height: 720,
        },
      };
      const spec = specs[kind] || specs['word-guess'];
      const existing = overlayPopouts[spec.key];
      if (existing && !existing.isDestroyed()) {
        existing.focus();
        return { success: true, url: spec.url };
      }
      const win = new BrowserWindow({
        width: spec.width,
        height: spec.height,
        title: spec.title,
        autoHideMenuBar: true,
        webPreferences: {
          nodeIntegration: false,
          contextIsolation: true,
        },
      });
      overlayPopouts[spec.key] = win;
      win.on('closed', () => {
        if (overlayPopouts[spec.key] === win) delete overlayPopouts[spec.key];
      });
      void win.loadURL(spec.url);
      return { success: true, url: spec.url };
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
    for (const key of Object.keys(overlayPopouts)) {
      const win = overlayPopouts[key];
      if (win && !win.isDestroyed()) {
        try {
          win.close();
        } catch {
          // ignore
        }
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
    /** Initial state for a newly connected overlay. */
    getOverlayInitMessages() {
      return [
        { type: 'chatGamesStatus', data: getStatus() },
        { type: 'chatGamesChat', data: { type: 'chat', message: null, feed: feed.slice(-40) } },
      ];
    },
    getOverlayUrl,
    getWordGuessOverlayUrl,
    getLeaderboardOverlayUrl,
    getCombinedChatOverlayUrl,
    getSceneOverlayUrl,
    onTwitchChatMessage,
    /** Subscribe a game to every normalized chat message. Returns an unsubscribe function. */
    onMessage(listener) {
      emitter.on('message', listener);
      return () => emitter.off('message', listener);
    },
    guessStream,
    openOverlayWindow,
    shutdown,
    // test hooks
    _ingestChat: ingestChat,
    _wordGame: wordGame,
    _testMode: testMode,
    _tiktok: tiktok,
    _youtube: youtube,
    _leaderboard: leaderboard,
    _joinRoster: joinRoster,
    _gameHost: gameHost,
  };
}

module.exports = { createChatGamesService };
