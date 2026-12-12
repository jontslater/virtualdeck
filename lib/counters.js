const crypto = require('crypto');

function normalizeCommandKeyword(value) {
  const raw = String(value || '').trim().toLowerCase();
  if (!raw) return '';
  return raw.startsWith('!') ? raw.slice(1) : raw;
}

function createCounterId() {
  if (crypto.randomUUID) return crypto.randomUUID();
  return `ctr_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
}

function defaultCountersData() {
  return {
    counters: [],
    cooldowns: {
      global: {},
      perUser: {},
    },
  };
}

/**
 * @param {unknown} data
 */
function normalizeCountersData(data) {
  const base = defaultCountersData();
  if (!data || typeof data !== 'object') return base;
  const rawCounters = Array.isArray(data.counters) ? data.counters : [];
  base.counters = rawCounters.map(normalizeCounterDefinition).filter((c) => c && c.id);
  if (data.cooldowns && typeof data.cooldowns === 'object') {
    base.cooldowns = {
      global: data.cooldowns.global && typeof data.cooldowns.global === 'object' ? { ...data.cooldowns.global } : {},
      perUser:
        data.cooldowns.perUser && typeof data.cooldowns.perUser === 'object' ? { ...data.cooldowns.perUser } : {},
    };
  }
  return base;
}

/**
 * @param {object} counter
 */
function normalizeCounterDefinition(counter) {
  if (!counter || typeof counter !== 'object') return null;
  const command = normalizeCommandKeyword(counter.command);
  const id = counter.id ? String(counter.id) : createCounterId();
  const name = String(counter.name || command || 'Counter').trim() || 'Counter';
  let count = Number(counter.count);
  if (!Number.isFinite(count) || count < 0) count = 0;
  count = Math.floor(count);

  const perUserCooldownSeconds = Math.max(0, Math.floor(Number(counter.perUserCooldownSeconds) || 0));
  const globalCooldownSeconds = Math.max(0, Math.floor(Number(counter.globalCooldownSeconds) || 0));

  return {
    id,
    name,
    command,
    rewardId: counter.rewardId ? String(counter.rewardId) : '',
    rewardName: counter.rewardName ? String(counter.rewardName).trim() : '',
    messageTemplate:
      counter.messageTemplate != null
        ? String(counter.messageTemplate)
        : '{streamer} has triggered {counter} {count} times.',
    enabled: counter.enabled !== false,
    perUserCooldownSeconds,
    globalCooldownSeconds,
    count,
  };
}

/**
 * @param {string} template
 * @param {{ count: number, streamer?: string, user?: string, counter?: string, counterName?: string }} ctx
 */
function fillCounterMessageTemplate(template, ctx) {
  const count = ctx && Number.isFinite(ctx.count) ? String(ctx.count) : '0';
  const streamer = (ctx && ctx.streamer) || 'streamer';
  const user = (ctx && ctx.user) || 'viewer';
  const counterLabel = (ctx && (ctx.counter || ctx.counterName)) || 'counter';
  return String(template || '')
    .replace(/\{count\}/g, count)
    .replace(/\{streamer\}/g, streamer)
    .replace(/\{user\}/g, user)
    .replace(/\{counter\}/g, counterLabel);
}

/**
 * @param {string} message
 * @returns {{ keyword: string, tokens: string[] } | null}
 */
function parseCounterChatParts(message) {
  const trimmed = String(message || '').trim();
  if (!trimmed.startsWith('!')) return null;
  const withoutBang = trimmed.slice(1).trim();
  if (!withoutBang) return null;
  const tokens = withoutBang.split(/\s+/).filter(Boolean);
  if (!tokens.length) return null;
  return {
    keyword: tokens[0].toLowerCase(),
    tokens: tokens.slice(1).map((t) => t.toLowerCase()),
  };
}

/**
 * @param {object[]} counters
 * @param {string} keyword
 */
function findCounterByCommand(counters, keyword) {
  const key = normalizeCommandKeyword(keyword);
  if (!key) return null;
  return (counters || []).find((c) => c.enabled !== false && normalizeCommandKeyword(c.command) === key) || null;
}

function getCounterIndex(data, counterId) {
  return (data.counters || []).findIndex((c) => c.id === counterId);
}

function setCounterCount(data, counterId, nextCount) {
  const idx = getCounterIndex(data, counterId);
  if (idx < 0) return { ok: false, reason: 'not_found' };
  let count = Math.floor(Number(nextCount));
  if (!Number.isFinite(count) || count < 0) count = 0;
  data.counters[idx] = { ...data.counters[idx], count };
  return { ok: true, counter: data.counters[idx] };
}

function isCooldownActive(lastAt, cooldownSeconds, nowMs) {
  if (!cooldownSeconds || cooldownSeconds <= 0) return false;
  if (!lastAt) return false;
  return nowMs - lastAt < cooldownSeconds * 1000;
}

/**
 * @param {ReturnType<typeof defaultCountersData>} data
 * @param {string} counterId
 * @param {string} userKey
 * @param {number} nowMs
 */
function checkCounterCooldowns(data, counterId, userKey, nowMs) {
  const counter = (data.counters || []).find((c) => c.id === counterId);
  if (!counter) return { blocked: true, reason: 'not_found' };

  const globalKey = counterId;
  const globalLast = data.cooldowns.global[globalKey];
  if (isCooldownActive(globalLast, counter.globalCooldownSeconds, nowMs)) {
    return { blocked: true, reason: 'global_cooldown', counter };
  }

  const userMap = data.cooldowns.perUser[counterId] || {};
  const userLast = userMap[userKey];
  if (isCooldownActive(userLast, counter.perUserCooldownSeconds, nowMs)) {
    return { blocked: true, reason: 'user_cooldown', counter };
  }

  return { blocked: false, counter };
}

function recordCounterCooldowns(data, counterId, userKey, nowMs) {
  data.cooldowns.global[counterId] = nowMs;
  if (!data.cooldowns.perUser[counterId]) data.cooldowns.perUser[counterId] = {};
  data.cooldowns.perUser[counterId][userKey] = nowMs;
}

/**
 * Viewer increment (chat command base or redeem).
 * @param {ReturnType<typeof defaultCountersData>} data
 */
function incrementCounter(data, counterId, options) {
  const opts = options || {};
  const nowMs = opts.nowMs != null ? opts.nowMs : Date.now();
  const userKey = opts.userKey ? String(opts.userKey).toLowerCase() : 'anonymous';

  const cd = checkCounterCooldowns(data, counterId, userKey, nowMs);
  if (cd.blocked) {
    return { ok: false, reason: cd.reason, counter: cd.counter || null };
  }

  const idx = getCounterIndex(data, counterId);
  if (idx < 0) return { ok: false, reason: 'not_found' };
  const counter = data.counters[idx];
  const next = (counter.count || 0) + 1;
  data.counters[idx] = { ...counter, count: next };
  recordCounterCooldowns(data, counterId, userKey, nowMs);

  return {
    ok: true,
    counter: data.counters[idx],
    message: fillCounterMessageTemplate(counter.messageTemplate, {
      count: next,
      streamer: opts.streamer,
      user: opts.user,
      counter: counter.name,
      counterName: counter.name,
    }),
  };
}

/**
 * Parse mod/streamer counter subcommands on a message that matched a counter keyword.
 * @returns {{ type: 'increment' | 'reset' | 'set' | 'decrement', value?: number } | null}
 */
function parseCounterModSubcommand(parts) {
  if (!parts || !parts.tokens || !parts.tokens.length) {
    return { type: 'increment' };
  }
  const [sub, arg] = parts.tokens;
  if (sub === 'reset') return { type: 'reset' };
  if (sub === 'set') {
    const n = Number(arg);
    if (!Number.isFinite(n) || n < 0) return { type: 'invalid' };
    return { type: 'set', value: Math.floor(n) };
  }
  if (sub === '-1' || sub === 'dec' || sub === 'decrement') {
    return { type: 'decrement' };
  }
  return { type: 'increment' };
}

/**
 * Handle a chat message that may target a configured counter command.
 * @param {ReturnType<typeof defaultCountersData>} data
 * @param {string} message
 * @param {{ isAuthorized: boolean, userKey: string, userDisplay: string, streamer: string, nowMs?: number }} ctx
 */
function handleCounterChatMessage(data, message, ctx) {
  const parts = parseCounterChatParts(message);
  if (!parts) return { handled: false };

  const counter = findCounterByCommand(data.counters, parts.keyword);
  if (!counter) return { handled: false };

  const action = parseCounterModSubcommand(parts);
  const nowMs = ctx.nowMs != null ? ctx.nowMs : Date.now();

  if (action.type === 'invalid') {
    return { handled: true, ok: false, reason: 'invalid_set_value', counter };
  }

  if (action.type !== 'increment') {
    if (!ctx.isAuthorized) {
      return { handled: true, ok: false, reason: 'not_authorized', counter };
    }
    if (action.type === 'reset') {
      const res = setCounterCount(data, counter.id, 0);
      return { handled: true, ok: res.ok, counter: res.counter, action: 'reset' };
    }
    if (action.type === 'set') {
      const res = setCounterCount(data, counter.id, action.value);
      return { handled: true, ok: res.ok, counter: res.counter, action: 'set' };
    }
    if (action.type === 'decrement') {
      const current = counter.count || 0;
      const res = setCounterCount(data, counter.id, Math.max(0, current - 1));
      return { handled: true, ok: res.ok, counter: res.counter, action: 'decrement' };
    }
  }

  const inc = incrementCounter(data, counter.id, {
    nowMs,
    userKey: ctx.userKey,
    user: ctx.userDisplay,
    streamer: ctx.streamer,
  });
  if (!inc.ok) {
    return { handled: true, ok: false, reason: inc.reason, counter: inc.counter || counter };
  }
  return {
    handled: true,
    ok: true,
    counter: inc.counter,
    message: inc.message,
    action: 'increment',
  };
}

/**
 * @param {ReturnType<typeof defaultCountersData>} data
 * @param {object} event
 * @param {{ streamer?: string, userDisplay?: string, userKey?: string, nowMs?: number }} ctx
 */
function handleCounterRedemption(data, event, counter, ctx) {
  const { isCounterRewardRedemption } = require('./counter-reward');
  if (!isCounterRewardRedemption(event, counter)) {
    return { ok: false, reason: 'no_match' };
  }
  return incrementCounter(data, counter.id, {
    nowMs: ctx.nowMs,
    userKey: ctx.userKey || event.user_id || event.user_login || 'redeem',
    user:
      ctx.userDisplay ||
      event.display_name ||
      event.user_name ||
      event.user_login ||
      'viewer',
    streamer: ctx.streamer,
  });
}

module.exports = {
  normalizeCommandKeyword,
  createCounterId,
  defaultCountersData,
  normalizeCountersData,
  normalizeCounterDefinition,
  fillCounterMessageTemplate,
  parseCounterChatParts,
  findCounterByCommand,
  setCounterCount,
  incrementCounter,
  handleCounterChatMessage,
  handleCounterRedemption,
  parseCounterModSubcommand,
};