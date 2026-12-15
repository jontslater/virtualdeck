'use strict';

const { normalizeTwitchLogin, isValidTwitchLogin } = require('./twitch-login');
const {
  scopesIncludeShoutout,
  scopesIncludeWriteChat,
} = require('./twitch-oauth-scopes');

const DEFAULT_TEMPLATE =
  'Thanks for the raid {raider} with {viewers} viewers! Go show them some love, they were last streaming {game}: twitch.tv/{raider}';

const GLOBAL_SHOUTOUT_COOLDOWN_MS = 2 * 60 * 1000;
const PER_TARGET_SHOUTOUT_COOLDOWN_MS = 60 * 60 * 1000;
const QUEUE_SPACING_MS = 30 * 1000;
const CHAT_FALLBACK_MAX = 500;

function fillRaidShoutoutTemplate(template, ctx) {
  const t = String(template || DEFAULT_TEMPLATE);
  const map = {
    raider: ctx.raider || ctx.login || '',
    viewers: ctx.viewers != null ? String(ctx.viewers) : '',
    game: ctx.game || 'something fun',
    title: ctx.title || '',
  };
  return t.replace(/\{raider\}|\{viewers\}|\{game\}|\{title\}/gi, (m) => {
    const key = m.slice(1, -1).toLowerCase();
    return map[key] != null ? map[key] : '';
  });
}

class ShoutoutRateLimiter {
  constructor(nowFn = () => Date.now()) {
    this.nowFn = nowFn;
    this.lastGlobalAt = 0;
    this.perTarget = new Map();
  }

  canShoutoutTarget(login) {
    const now = this.nowFn();
    const key = normalizeTwitchLogin(login);
    if (this.lastGlobalAt > 0 && now - this.lastGlobalAt < GLOBAL_SHOUTOUT_COOLDOWN_MS) {
      const wait = GLOBAL_SHOUTOUT_COOLDOWN_MS - (now - this.lastGlobalAt);
      return { allowed: false, reason: 'global_cooldown', retryAfterMs: wait };
    }
    const lastTarget = this.perTarget.get(key);
    if (lastTarget != null && now - lastTarget < PER_TARGET_SHOUTOUT_COOLDOWN_MS) {
      const wait = PER_TARGET_SHOUTOUT_COOLDOWN_MS - (now - lastTarget);
      return { allowed: false, reason: 'target_cooldown', retryAfterMs: wait };
    }
    return { allowed: true };
  }

  recordShoutout(login) {
    const now = this.nowFn();
    this.lastGlobalAt = now;
    this.perTarget.set(normalizeTwitchLogin(login), now);
  }
}

class RaidShoutoutSession {
  constructor() {
    this.raids = [];
    this._idSeq = 1;
  }

  addRaid({ login, displayName, viewers, at, fake }) {
    const normalized = normalizeTwitchLogin(login);
    if (!isValidTwitchLogin(normalized)) return null;
    const entry = {
      id: `raid-${this._idSeq++}`,
      login: normalized,
      displayName: displayName || normalized,
      viewers: Number(viewers) || 0,
      at: at || new Date().toISOString(),
      shoutedOut: false,
      fake: !!fake,
    };
    this.raids.unshift(entry);
    return entry;
  }

  listRaids() {
    return [...this.raids];
  }

  getNewestUnshouted() {
    return this.raids.find((r) => !r.shoutedOut) || null;
  }

  getByLogin(login) {
    const key = normalizeTwitchLogin(login);
    return this.raids.find((r) => r.login === key && !r.shoutedOut) || null;
  }

  markShoutedOut(idOrLogin) {
    const key = normalizeTwitchLogin(idOrLogin);
    for (const r of this.raids) {
      if (r.id === idOrLogin || r.login === key) {
        if (!r.shoutedOut) {
          r.shoutedOut = true;
          return r;
        }
      }
    }
    return null;
  }

  unshoutedCount() {
    return this.raids.filter((r) => !r.shoutedOut).length;
  }
}

class RaidShoutoutQueue {
  constructor({ spacingMs = QUEUE_SPACING_MS, executeOne, nowFn = () => Date.now() } = {}) {
    this.spacingMs = spacingMs;
    this.executeOne = executeOne;
    this.nowFn = nowFn;
    this.items = [];
    this.running = false;
    this.lastFinishedAt = 0;
  }

  enqueueMany(targets) {
    for (const t of targets) {
      if (t) this.items.push(t);
    }
    void this._pump();
  }

  async _pump() {
    if (this.running) return;
    this.running = true;
    try {
      while (this.items.length > 0) {
        const wait = this.spacingMs - (this.nowFn() - this.lastFinishedAt);
        if (wait > 0) await new Promise((r) => setTimeout(r, wait));
        const next = this.items.shift();
        if (next && typeof this.executeOne === 'function') {
          await this.executeOne(next);
        }
        this.lastFinishedAt = this.nowFn();
      }
    } finally {
      this.running = false;
    }
  }
}

class RaidShoutoutHelixClient {
  constructor(deps) {
    this.fetchFn = deps.fetchFn || global.fetch;
    this.getClientId = deps.getClientId;
    this.getAccessToken = deps.getAccessToken;
    this.getBroadcasterId = deps.getBroadcasterId;
    this.getModeratorId = deps.getModeratorId || deps.getBroadcasterId;
  }

  _authHeaders() {
    const clientId = this.getClientId();
    const token = String(this.getAccessToken() || '').replace(/^oauth:/i, '').trim();
    if (!clientId || !token) throw new Error('Twitch is not connected');
    return {
      'Client-ID': clientId,
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    };
  }

  async validateToken() {
    const token = String(this.getAccessToken() || '').replace(/^oauth:/i, '').trim();
    if (!token) {
      return { ok: false, hasShoutoutScope: false, hasWriteChatScope: false, scopeStatus: 'not_connected' };
    }
    const resp = await this.fetchFn('https://id.twitch.tv/oauth2/validate', {
      headers: { Authorization: `OAuth ${token}` },
    });
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok) {
      return { ok: false, hasShoutoutScope: false, hasWriteChatScope: false, scopeStatus: 'invalid_token' };
    }
    const scopes = Array.isArray(data.scopes)
      ? data.scopes
      : String(data.scopes || '').split(/\s+/).filter(Boolean);
    return {
      ok: true,
      scopes,
      hasShoutoutScope: scopesIncludeShoutout(scopes),
      hasWriteChatScope: scopesIncludeWriteChat(scopes),
      login: data.login,
      userId: data.user_id,
    };
  }

  async fetchUserByLogin(login) {
    const key = normalizeTwitchLogin(login);
    const resp = await this.fetchFn(`https://api.twitch.tv/helix/users?login=${encodeURIComponent(key)}`, {
      headers: this._authHeaders(),
    });
    const body = await resp.json().catch(() => ({}));
    if (!resp.ok) throw new Error(body.message || `users failed (${resp.status})`);
    return (body.data && body.data[0]) || null;
  }

  async fetchStreamByUserId(userId) {
    const resp = await this.fetchFn(
      `https://api.twitch.tv/helix/streams?user_id=${encodeURIComponent(userId)}`,
      { headers: this._authHeaders() },
    );
    const body = await resp.json().catch(() => ({}));
    if (!resp.ok) throw new Error(body.message || `streams failed (${resp.status})`);
    return (body.data && body.data[0]) || null;
  }

  async fetchChannelInfo(broadcasterId) {
    const resp = await this.fetchFn(
      `https://api.twitch.tv/helix/channels?broadcaster_id=${encodeURIComponent(broadcasterId)}`,
      { headers: this._authHeaders() },
    );
    const body = await resp.json().catch(() => ({}));
    if (!resp.ok) throw new Error(body.message || `channels failed (${resp.status})`);
    return (body.data && body.data[0]) || null;
  }

  async isBroadcasterLive(broadcasterId) {
    const stream = await this.fetchStreamByUserId(broadcasterId);
    return !!stream;
  }

  async sendNativeShoutout(toUserId) {
    const broadcasterId = await this.getBroadcasterId();
    const moderatorId = await this.getModeratorId();
    if (!broadcasterId || !moderatorId || !toUserId) {
      return { ok: false, error: 'missing_ids' };
    }
    const resp = await this.fetchFn('https://api.twitch.tv/helix/chat/shoutouts', {
      method: 'POST',
      headers: this._authHeaders(),
      body: JSON.stringify({
        broadcaster_id: broadcasterId,
        moderator_id: moderatorId,
        to_user_id: toUserId,
      }),
    });
    const body = await resp.json().catch(() => ({}));
    if (resp.ok) return { ok: true };

    const msg = String(body.message || body.error || resp.statusText || '');
    const needsReconnect = resp.status === 401 || resp.status === 403 || /scope/i.test(msg);
    const notLive = resp.status === 400 && /not live|offline|stream/i.test(msg);
    const cooldown = resp.status === 429 || /cooldown|too many|rate/i.test(msg);
    const retryAfter =
      body.retry_after != null
        ? Number(body.retry_after) * 1000
        : body.data && body.data[0] && body.data[0].retry_after != null
          ? Number(body.data[0].retry_after) * 1000
          : null;

    if (needsReconnect) {
      return { ok: false, needsReconnect: true, error: 'Reconnect Twitch for shoutouts (moderator:manage:shoutouts).' };
    }
    if (notLive) return { ok: false, reason: 'not_live', error: 'Native shoutout requires you to be live.' };
    if (cooldown) {
      return {
        ok: false,
        reason: 'cooldown',
        retryAfterMs: retryAfter,
        error: retryAfter
          ? `Shoutout on cooldown — try again in ${Math.ceil(retryAfter / 1000)}s.`
          : msg || 'Shoutout on cooldown.',
      };
    }
    return { ok: false, error: msg || `Shoutout failed (${resp.status})` };
  }

  async sendHelixChatMessage(message) {
    const broadcasterId = await this.getBroadcasterId();
    const senderId = broadcasterId;
    if (!broadcasterId || !senderId) return { ok: false, error: 'missing_ids' };
    const text = String(message || '').trim().slice(0, CHAT_FALLBACK_MAX);
    if (!text) return { ok: false, error: 'empty_message' };

    const resp = await this.fetchFn('https://api.twitch.tv/helix/chat/messages', {
      method: 'POST',
      headers: this._authHeaders(),
      body: JSON.stringify({
        broadcaster_id: broadcasterId,
        sender_id: senderId,
        message: text,
      }),
    });
    const body = await resp.json().catch(() => ({}));
    if (resp.ok) return { ok: true };

    const msg = String(body.message || body.error || '');
    const needsReconnect = resp.status === 401 || resp.status === 403 || /scope/i.test(msg);
    if (needsReconnect) {
      return { ok: false, needsReconnect: true, error: 'Reconnect Twitch for chat (user:write:chat).' };
    }
    return { ok: false, error: msg || `Chat send failed (${resp.status})` };
  }
}

async function buildRaiderContext(helix, login) {
  const user = await helix.fetchUserByLogin(login);
  if (!user) {
    return {
      login: normalizeTwitchLogin(login),
      raider: normalizeTwitchLogin(login),
      game: 'something fun',
      title: '',
      description: '',
      tags: [],
    };
  }
  let game = 'something fun';
  let title = '';
  const channel = await helix.fetchChannelInfo(user.id).catch(() => null);
  const stream = await helix.fetchStreamByUserId(user.id).catch(() => null);
  if (stream && stream.game_name) game = stream.game_name;
  else if (channel && channel.game_name) game = channel.game_name;
  if (stream && stream.title) title = stream.title;
  else if (channel && channel.title) title = channel.title;
  const tags = channel && Array.isArray(channel.tags) ? channel.tags : [];
  return {
    login: user.login,
    raider: user.display_name || user.login,
    userId: user.id,
    game,
    title,
    description: user.description || '',
    tags,
  };
}

module.exports = {
  DEFAULT_TEMPLATE,
  GLOBAL_SHOUTOUT_COOLDOWN_MS,
  PER_TARGET_SHOUTOUT_COOLDOWN_MS,
  QUEUE_SPACING_MS,
  fillRaidShoutoutTemplate,
  ShoutoutRateLimiter,
  RaidShoutoutSession,
  RaidShoutoutQueue,
  RaidShoutoutHelixClient,
  buildRaiderContext,
};