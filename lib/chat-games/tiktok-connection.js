'use strict';

const { EventEmitter } = require('events');
const { fetchEulerJwt } = require('./euler-client');
const { normalizeChatMessage } = require('./message');
const { friendlyTikTokError } = require('./friendly-errors');

const MAX_BACKOFF_MS = 60_000;
const BASE_BACKOFF_MS = 2_000;
/** Euler JWTs from virtualdeck.app are short-lived (~120s); refresh before expiry. */
const JWT_REFRESH_MS = 90_000;

/**
 * Local-only TikTok LIVE chat reader (tiktok-live-connector).
 * Never relays through VirtualDeck servers — only uses virtualdeck.app for short-lived Euler JWTs.
 */
function createTikTokLiveSession(deps = {}) {
  const emitter = new EventEmitter();
  let connection = null;
  let connectGen = 0;
  let reconnectTimer = null;
  let jwtRefreshTimer = null;
  let intentionalStop = false;
  let attempt = 0;
  let connectedAt = 0;
  let lastOptions = {};
  let state = {
    status: 'idle', // idle | connecting | connected | reconnecting | error | stopped
    uniqueId: '',
    error: null,
    lastConnectedAt: null,
  };

  function setState(patch) {
    state = { ...state, ...patch };
    emitter.emit('state', { ...state });
  }

  function clearReconnect() {
    if (reconnectTimer) clearTimeout(reconnectTimer);
    reconnectTimer = null;
  }

  function clearJwtRefresh() {
    if (jwtRefreshTimer) clearTimeout(jwtRefreshTimer);
    jwtRefreshTimer = null;
  }

  async function loadConnector() {
    if (deps.connectorModule) return deps.connectorModule;
    return import('tiktok-live-connector');
  }

  async function applyJwt(SignConfig, token) {
    SignConfig.apiKey = undefined;
    SignConfig.baseOptions = SignConfig.baseOptions || {};
    SignConfig.baseOptions.headers = {
      ...(SignConfig.baseOptions.headers || {}),
      'x-jwt-key': token,
    };
    // Force new Euler clients so a fresh JWT is used after reconnect.
    SignConfig.cachedInstances = undefined;
  }

  function scheduleJwtRefresh(uniqueId, options, SignConfig) {
    clearJwtRefresh();
    jwtRefreshTimer = setTimeout(() => {
      void (async () => {
        if (intentionalStop || !connection) return;
        try {
          const apiBaseUrl = options.apiBaseUrl || deps.apiBaseUrl || 'https://virtualdeck.app';
          const tokenResult = await fetchEulerJwt({
            apiBaseUrl,
            uniqueId,
            fetchImpl: deps.fetchImpl,
          });
          if (tokenResult.ok) {
            await applyJwt(SignConfig, tokenResult.token);
            scheduleJwtRefresh(uniqueId, options, SignConfig);
          } else {
            console.warn('[ChatGames] TikTok JWT refresh failed:', tokenResult.error);
            scheduleReconnect(uniqueId, options);
          }
        } catch (err) {
          console.warn('[ChatGames] TikTok JWT refresh error:', err && err.message);
          scheduleReconnect(uniqueId, options);
        }
      })();
    }, JWT_REFRESH_MS);
    if (typeof jwtRefreshTimer.unref === 'function') jwtRefreshTimer.unref();
  }

  function emitChatData(data) {
    try {
      const createTime = Number(data?.createTime || data?.common?.createTime || 0);
      // Skip deep backlog from processInitialData (keep a small grace window).
      if (connectedAt && createTime && createTime < connectedAt - 15_000) return;

      const user = data?.user?.uniqueId || data?.user?.nickname || 'tiktok_user';
      const displayName = data?.user?.nickname || user;
      const message = data?.comment || data?.content || '';
      if (!message) return;
      emitter.emit(
        'chat',
        normalizeChatMessage({
          platform: 'tiktok',
          user,
          displayName,
          message,
          timestamp: createTime || Date.now(),
          badges: {},
          simulated: false,
        }),
      );
    } catch (err) {
      console.warn('[ChatGames] TikTok chat parse error:', err && err.message);
    }
  }

  async function connect(uniqueId, options = {}) {
    const id = String(uniqueId || '')
      .trim()
      .replace(/^@/, '');
    if (!id) {
      setState({ status: 'error', error: 'Enter a TikTok LIVE username to connect.', uniqueId: '' });
      return { success: false, error: state.error };
    }

    intentionalStop = false;
    clearReconnect();
    clearJwtRefresh();
    connectGen += 1;
    const gen = connectGen;
    attempt = 0;
    lastOptions = { ...options };
    setState({ status: 'connecting', uniqueId: id, error: null });

    try {
      await disconnectInternal(false);
      if (gen !== connectGen) return { success: false, error: 'Superseded' };

      const apiBaseUrl = options.apiBaseUrl || deps.apiBaseUrl || 'https://virtualdeck.app';
      const tokenResult = await fetchEulerJwt({
        apiBaseUrl,
        uniqueId: id,
        fetchImpl: deps.fetchImpl,
      });
      if (!tokenResult.ok) {
        const err = friendlyTikTokError(
          tokenResult.error ||
            'Could not get a TikTok signing token from virtualdeck.app. Check server env (EULER_API_KEY, EULER_ACCOUNT_ID).',
        );
        setState({ status: 'error', error: err, uniqueId: id });
        scheduleReconnect(id, options);
        return { success: false, error: err };
      }
      if (gen !== connectGen) return { success: false, error: 'Superseded' };

      const mod = await loadConnector();
      const { TikTokLiveConnection, SignConfig, ControlEvent, WebcastEvent, RoomIdRouteConfig } = mod;
      // Avoid the Euler "Business plan" room-id fallback when HTML/API lookups fail.
      try {
        if (RoomIdRouteConfig) RoomIdRouteConfig.skipFetchRoomIdFromEulerRoute = true;
      } catch {
        /* ignore */
      }
      await applyJwt(SignConfig, tokenResult.token);

      connection = new TikTokLiveConnection(id, {
        // Initial backlog helps confirm the chat pipe; emitChatData drops old backlog.
        processInitialData: true,
        enableExtendedGiftInfo: false,
        requestPollingIntervalMs: 2000,
        fetchRoomInfoOnConnect: true,
      });

      connection.on(ControlEvent.CONNECTED, () => {
        if (gen !== connectGen) return;
        attempt = 0;
        connectedAt = Date.now();
        setState({
          status: 'connected',
          uniqueId: id,
          error: null,
          lastConnectedAt: connectedAt,
        });
        scheduleJwtRefresh(id, options, SignConfig);
      });

      connection.on(ControlEvent.DISCONNECTED, () => {
        if (gen !== connectGen || intentionalStop) return;
        clearJwtRefresh();
        setState({
          status: 'reconnecting',
          uniqueId: id,
          error: 'TikTok LIVE disconnected. Reconnecting…',
        });
        scheduleReconnect(id, options);
      });

      connection.on(ControlEvent.ERROR, (err) => {
        if (gen !== connectGen || intentionalStop) return;
        const message = friendlyTikTokError(
          (err && (err.message || err.info || err.reason)) || 'TikTok connection error',
        );
        setState({ status: 'error', uniqueId: id, error: message });
        // connect() may still reject; reconnect from catch / here without doubling storms.
      });

      connection.on(WebcastEvent.CHAT, (data) => {
        if (gen !== connectGen) return;
        emitChatData(data);
      });

      try {
        await connection.connect();
      } catch (err) {
        const message = friendlyTikTokError((err && err.message) || 'Failed to connect to TikTok LIVE');
        setState({ status: 'error', uniqueId: id, error: message });
        scheduleReconnect(id, options);
        return { success: false, error: message };
      }
      if (gen !== connectGen) return { success: false, error: 'Superseded' };
      if (state.status === 'error') {
        scheduleReconnect(id, options);
        return { success: false, error: state.error };
      }
      return { success: true };
    } catch (err) {
      const message = friendlyTikTokError((err && err.message) || 'Failed to connect to TikTok LIVE');
      setState({ status: 'error', uniqueId: id, error: message });
      scheduleReconnect(id, options);
      return { success: false, error: message };
    }
  }

  function scheduleReconnect(uniqueId, options) {
    if (intentionalStop) return;
    clearReconnect();
    clearJwtRefresh();
    attempt += 1;
    const delay = Math.min(MAX_BACKOFF_MS, BASE_BACKOFF_MS * 2 ** Math.min(attempt - 1, 5));
    setState({
      status: state.status === 'connected' ? 'reconnecting' : 'error',
      error:
        state.error ||
        `TikTok disconnected. Retrying in ${Math.round(delay / 1000)}s…`,
    });
    reconnectTimer = setTimeout(() => {
      if (intentionalStop) return;
      setState({ status: 'reconnecting', error: 'Reconnecting to TikTok LIVE…' });
      void connect(uniqueId, options || lastOptions);
    }, delay);
  }

  async function disconnectInternal(markStopped) {
    clearReconnect();
    clearJwtRefresh();
    const conn = connection;
    connection = null;
    if (conn) {
      try {
        conn.removeAllListeners();
        await conn.disconnect();
      } catch {
        // ignore
      }
    }
    if (markStopped) {
      setState({ status: 'stopped', error: null });
    }
  }

  async function disconnect() {
    intentionalStop = true;
    connectGen += 1;
    await disconnectInternal(true);
    return { success: true };
  }

  function getState() {
    return { ...state };
  }

  return {
    connect,
    disconnect,
    getState,
    on: emitter.on.bind(emitter),
    off: emitter.off.bind(emitter),
    once: emitter.once.bind(emitter),
  };
}

module.exports = { createTikTokLiveSession };
