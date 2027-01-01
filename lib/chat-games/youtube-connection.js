'use strict';

const { EventEmitter } = require('events');
const { normalizeChatMessage } = require('./message');
const {
  createYouTubeTokenStore,
  refreshAccessToken,
  startInstalledAppOAuth,
} = require('./youtube-oauth');

const YT_API = 'https://www.googleapis.com/youtube/v3';
/** liveChatMessages.list costs 5 units; stay well under 10k/day default. */
const MIN_POLL_MS = 4000;
const MAX_POLL_MS = 30000;
const BACKOFF_ON_QUOTA_MS = 60_000;

function extractVideoId(input) {
  const raw = String(input || '').trim();
  if (!raw) return '';
  if (/^[\w-]{11}$/.test(raw)) return raw;
  try {
    const u = new URL(raw);
    if (u.hostname.includes('youtu.be')) {
      return u.pathname.replace(/^\//, '').slice(0, 11);
    }
    const v = u.searchParams.get('v');
    if (v) return v.slice(0, 11);
    const parts = u.pathname.split('/').filter(Boolean);
    const liveIdx = parts.indexOf('live');
    if (liveIdx >= 0 && parts[liveIdx + 1]) return parts[liveIdx + 1].slice(0, 11);
  } catch {
    /* ignore */
  }
  return '';
}

function friendlyYouTubeError(raw) {
  const text = String(raw || '').trim();
  const lower = text.toLowerCase();
  if (!text) return '';
  if (lower.includes('quota') || lower.includes('daily limit') || lower.includes('exceeded')) {
    return 'YouTube API quota exceeded for today. Chat polling paused — try again tomorrow or raise the quota in Google Cloud.';
  }
  if (lower.includes('livechatended') || lower.includes('live chat has ended') || lower.includes('forbidden')) {
    return 'YouTube live chat ended or is unavailable.';
  }
  if (lower.includes('invalid_grant') || lower.includes('revoked')) {
    return 'YouTube authorization expired. Sign in again.';
  }
  if (text.length > 200) return 'YouTube connection error. Check credentials and try again.';
  return text;
}

/**
 * YouTube LIVE chat reader (Data API v3).
 * Auth: OAuth desktop client (preferred) and/or API key for public chat + video lookup.
 */
function createYouTubeLiveSession(deps = {}) {
  const emitter = new EventEmitter();
  const store = createYouTubeTokenStore(deps.tokenPath, {
    safeStorage: deps.safeStorage || null,
  });
  const fetchImpl = deps.fetchImpl || (typeof fetch === 'function' ? fetch : null);

  let pollTimer = null;
  let connectGen = 0;
  let intentionalStop = false;
  let pageToken = '';
  let unitsUsedApprox = 0;
  let state = {
    status: 'idle', // idle | connecting | connected | reconnecting | error | stopped | auth_required
    liveChatId: '',
    videoId: '',
    broadcastTitle: '',
    error: null,
    quotaHint: null,
    unitsUsedApprox: 0,
    lastMessageAt: null,
    auth: 'none', // none | oauth | apiKey
  };

  function setState(patch) {
    state = { ...state, ...patch, unitsUsedApprox };
    if (state.error) state.error = friendlyYouTubeError(state.error) || state.error;
    emitter.emit('state', { ...state });
  }

  function clearPoll() {
    if (pollTimer) clearTimeout(pollTimer);
    pollTimer = null;
  }

  function getCreds() {
    return store.load();
  }

  async function ensureAccessToken() {
    const creds = getCreds();
    if (!creds.clientId || !creds.clientSecret || !creds.refreshToken) {
      return { ok: false, error: 'YouTube OAuth not connected. Add Client ID/Secret and sign in.' };
    }
    if (creds.accessToken && creds.expiresAt && Date.now() < creds.expiresAt - 60_000) {
      return { ok: true, accessToken: creds.accessToken, creds };
    }
    const refreshed = await refreshAccessToken({
      clientId: creds.clientId,
      clientSecret: creds.clientSecret,
      refreshToken: creds.refreshToken,
      fetchImpl,
    });
    if (!refreshed.ok) return refreshed;
    store.save({
      accessToken: refreshed.accessToken,
      expiresAt: Date.now() + refreshed.expiresIn * 1000,
    });
    return { ok: true, accessToken: refreshed.accessToken, creds: getCreds() };
  }

  async function ytFetch(pathname, query, { authMode } = {}) {
    if (!fetchImpl) return { ok: false, error: 'No fetch implementation available' };
    const creds = getCreds();
    const url = new URL(`${YT_API}${pathname}`);
    Object.entries(query || {}).forEach(([k, v]) => {
      if (v != null && v !== '') url.searchParams.set(k, String(v));
    });

    const headers = {};
    let mode = authMode;
    if (!mode) {
      if (creds.refreshToken) mode = 'oauth';
      else if (creds.apiKey) mode = 'apiKey';
      else mode = 'none';
    }

    if (mode === 'oauth') {
      const tok = await ensureAccessToken();
      if (!tok.ok) return tok;
      headers.Authorization = `Bearer ${tok.accessToken}`;
    } else if (mode === 'apiKey') {
      if (!creds.apiKey) return { ok: false, error: 'Missing YouTube API key.' };
      url.searchParams.set('key', creds.apiKey);
    } else {
      return { ok: false, error: 'Configure YouTube OAuth or an API key first.' };
    }

    const res = await fetchImpl(url.toString(), { headers });
    const json = await res.json().catch(() => ({}));
    // Approximate quota: list endpoints we use are typically 1–5 units.
    unitsUsedApprox += pathname.includes('liveChat') ? 5 : 1;

    if (!res.ok) {
      const errMsg =
        (json.error && (json.error.message || (json.error.errors && json.error.errors[0] && json.error.errors[0].reason))) ||
        `YouTube API HTTP ${res.status}`;
      const reason = json.error && json.error.errors && json.error.errors[0] && json.error.errors[0].reason;
      return {
        ok: false,
        status: res.status,
        reason: reason || null,
        error: errMsg,
        quota: reason === 'quotaExceeded' || res.status === 403 && /quota/i.test(String(errMsg)),
      };
    }
    return { ok: true, data: json };
  }

  async function resolveLiveChatId(options = {}) {
    const videoId = extractVideoId(options.videoId || options.videoUrl || '');
    if (videoId) {
      const res = await ytFetch('/videos', {
        part: 'liveStreamingDetails,snippet',
        id: videoId,
      });
      if (!res.ok) return res;
      const item = res.data.items && res.data.items[0];
      const liveChatId = item && item.liveStreamingDetails && item.liveStreamingDetails.activeLiveChatId;
      if (!liveChatId) {
        return { ok: false, error: 'No active live chat on that video. Is the stream currently live?' };
      }
      return {
        ok: true,
        liveChatId,
        videoId,
        broadcastTitle: (item.snippet && item.snippet.title) || '',
      };
    }

    // OAuth path: find the authenticated user's active broadcast.
    const mine = await ytFetch(
      '/liveBroadcasts',
      {
        part: 'id,snippet,contentDetails,status',
        broadcastStatus: 'active',
        broadcastType: 'all',
        mine: 'true',
        maxResults: '5',
      },
      { authMode: 'oauth' },
    );
    if (!mine.ok) return mine;
    const item = mine.data.items && mine.data.items[0];
    if (!item) {
      return {
        ok: false,
        error: 'No active YouTube broadcast found on this account. Go live, or paste a live video URL/ID.',
      };
    }
    const liveChatId = item.snippet && item.snippet.liveChatId;
    if (!liveChatId) {
      return { ok: false, error: 'Active broadcast has no liveChatId yet. Wait a moment and retry.' };
    }
    return {
      ok: true,
      liveChatId,
      videoId: item.id || '',
      broadcastTitle: (item.snippet && item.snippet.title) || '',
    };
  }

  function emitChatItem(item) {
    try {
      const snippet = item.snippet || {};
      const author = item.authorDetails || {};
      if (snippet.type && snippet.type !== 'textMessageEvent' && snippet.type !== 'superChatEvent' && snippet.type !== 'superStickerEvent') {
        // Still allow membership / gift messages through as chat lines when text exists.
      }
      const text =
        (snippet.textMessageDetails && snippet.textMessageDetails.messageText) ||
        (snippet.superChatDetails && snippet.superChatDetails.userComment) ||
        (snippet.superStickerDetails && snippet.superStickerDetails.superStickerMetadata && snippet.superStickerDetails.superStickerMetadata.altText) ||
        '';
      if (!text && !(snippet.superChatDetails || snippet.superStickerDetails)) return;

      const gift = snippet.superChatDetails
        ? {
            type: 'superchat',
            amount: Number(snippet.superChatDetails.amountMicros || 0) / 1e6,
            currency: snippet.superChatDetails.currency,
          }
        : snippet.superStickerDetails
          ? { type: 'supersticker' }
          : null;

      const msg = normalizeChatMessage({
        id: item.id,
        platform: 'youtube',
        user: author.channelId || author.displayName || 'youtube_user',
        displayName: author.displayName || author.channelId || 'YouTube',
        message: text || (gift ? `[${gift.type}]` : ''),
        timestamp: snippet.publishedAt ? Date.parse(snippet.publishedAt) : Date.now(),
        badges: {
          isChatOwner: Boolean(author.isChatOwner),
          isChatModerator: Boolean(author.isChatModerator),
          isChatSponsor: Boolean(author.isChatSponsor),
          isVerified: Boolean(author.isVerified),
        },
        gift,
        simulated: false,
      });
      emitter.emit('chat', msg);
      setState({ lastMessageAt: Date.now() });
    } catch (err) {
      console.warn('[ChatGames] YouTube chat parse error:', err && err.message);
    }
  }

  async function pollOnce(gen) {
    if (intentionalStop || gen !== connectGen) return;
    const res = await ytFetch('/liveChat/messages', {
      part: 'snippet,authorDetails',
      liveChatId: state.liveChatId,
      pageToken: pageToken || undefined,
      maxResults: '200',
    });

    if (intentionalStop || gen !== connectGen) return;

    if (!res.ok) {
      if (res.quota || res.reason === 'quotaExceeded') {
        setState({
          status: 'error',
          error: res.error,
          quotaHint: 'quota_exceeded',
        });
        schedulePoll(gen, BACKOFF_ON_QUOTA_MS);
        return;
      }
      if (res.reason === 'liveChatEnded' || /ended/i.test(String(res.error))) {
        setState({ status: 'stopped', error: res.error, liveChatId: state.liveChatId });
        return;
      }
      setState({ status: 'reconnecting', error: res.error });
      schedulePoll(gen, Math.min(MAX_POLL_MS, MIN_POLL_MS * 2));
      return;
    }

    const items = res.data.items || [];
    items.forEach(emitChatItem);
    pageToken = res.data.nextPageToken || pageToken;
    const interval = Math.min(
      MAX_POLL_MS,
      Math.max(MIN_POLL_MS, Number(res.data.pollingIntervalMillis) || MIN_POLL_MS),
    );
    setState({
      status: 'connected',
      error: null,
      quotaHint: null,
      auth: getCreds().refreshToken ? 'oauth' : 'apiKey',
    });
    schedulePoll(gen, interval);
  }

  function schedulePoll(gen, delayMs) {
    clearPoll();
    pollTimer = setTimeout(() => {
      void pollOnce(gen);
    }, delayMs);
    if (typeof pollTimer.unref === 'function') pollTimer.unref();
  }

  async function connect(options = {}) {
    intentionalStop = false;
    clearPoll();
    connectGen += 1;
    const gen = connectGen;
    pageToken = '';
    setState({ status: 'connecting', error: null, quotaHint: null });

    const creds = getCreds();
    if (!creds.refreshToken && !creds.apiKey) {
      setState({ status: 'auth_required', error: 'Add YouTube OAuth credentials (or API key) and connect.' });
      return { success: false, error: state.error };
    }
    if (options.videoUrl || options.videoId) {
      // allow lookup with API key alone
    } else if (!creds.refreshToken) {
      setState({
        status: 'auth_required',
        error: 'Finding your own active broadcast requires OAuth. Paste a live video URL, or sign in with Google.',
      });
      return { success: false, error: state.error };
    }

    try {
      const resolved = await resolveLiveChatId(options);
      if (!resolved.ok) {
        setState({ status: 'error', error: resolved.error });
        return { success: false, error: state.error };
      }
      if (gen !== connectGen) return { success: false, error: 'Superseded' };
      setState({
        status: 'connected',
        liveChatId: resolved.liveChatId,
        videoId: resolved.videoId || '',
        broadcastTitle: resolved.broadcastTitle || '',
        error: null,
        auth: creds.refreshToken ? 'oauth' : 'apiKey',
      });
      schedulePoll(gen, 250);
      return { success: true, liveChatId: resolved.liveChatId };
    } catch (err) {
      setState({ status: 'error', error: err.message || 'YouTube connect failed' });
      return { success: false, error: state.error };
    }
  }

  async function disconnect() {
    intentionalStop = true;
    connectGen += 1;
    clearPoll();
    setState({
      status: 'stopped',
      error: null,
      liveChatId: '',
      videoId: '',
      broadcastTitle: '',
    });
    return { success: true };
  }

  async function saveCredentials(patch) {
    const next = store.save({
      clientId: patch.clientId != null ? String(patch.clientId).trim() : undefined,
      clientSecret: patch.clientSecret != null ? String(patch.clientSecret).trim() : undefined,
      apiKey: patch.apiKey != null ? String(patch.apiKey).trim() : undefined,
    });
    return { success: true, hasClient: Boolean(next.clientId && next.clientSecret), hasApiKey: Boolean(next.apiKey) };
  }

  async function beginOAuth({ openExternal } = {}) {
    const creds = getCreds();
    const result = await startInstalledAppOAuth({
      clientId: creds.clientId,
      clientSecret: creds.clientSecret,
      openExternal: openExternal || deps.openExternal,
      fetchImpl,
    });
    if (!result.ok) {
      setState({ status: 'auth_required', error: result.error });
      return result;
    }
    store.save({
      accessToken: result.accessToken,
      refreshToken: result.refreshToken || creds.refreshToken,
      expiresAt: Date.now() + (result.expiresIn || 3600) * 1000,
    });
    setState({ status: 'idle', error: null, auth: 'oauth' });
    return { success: true, ok: true };
  }

  function signOut() {
    store.clearTokens();
    void disconnect();
    setState({ status: 'idle', auth: 'none', error: null });
    return { success: true };
  }

  function getPublicCreds() {
    const c = getCreds();
    return {
      clientId: c.clientId || '',
      hasClientSecret: Boolean(c.clientSecret),
      hasApiKey: Boolean(c.apiKey),
      hasRefreshToken: Boolean(c.refreshToken),
      channelTitle: c.channelTitle || '',
      // never return secrets
    };
  }

  function getState() {
    return { ...state, unitsUsedApprox };
  }

  return {
    connect,
    disconnect,
    saveCredentials,
    beginOAuth,
    signOut,
    getState,
    getPublicCreds,
    extractVideoId,
    on: emitter.on.bind(emitter),
    off: emitter.off.bind(emitter),
    once: emitter.once.bind(emitter),
    _store: store,
    _ytFetch: ytFetch,
    _resolveLiveChatId: resolveLiveChatId,
    _emitChatItem: emitChatItem,
  };
}

module.exports = {
  createYouTubeLiveSession,
  extractVideoId,
  friendlyYouTubeError,
};
