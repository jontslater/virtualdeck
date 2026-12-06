/**
 * Subathon timer defaults, migration, and time helpers.
 */

const DEFAULT_TIER_SECONDS = Object.freeze({
  '1000': 120,
  '2000': 240,
  '3000': 600,
});

const DEFAULT_SUBATHON_CONFIG = Object.freeze({
  enabled: true,
  /** idle | running | paused */
  timerState: 'idle',
  /** Milliseconds remaining on the clock */
  remainingMs: 4 * 60 * 60 * 1000,
  /** Wall time when the current run segment started (running only) */
  runAnchorMs: 0,
  /** Remaining ms at runAnchorMs */
  runAnchorRemainingMs: 0,
  /** Default countdown duration when starting fresh */
  startDurationMs: 4 * 60 * 60 * 1000,
  subSecondsByTier: { ...DEFAULT_TIER_SECONDS },
  resubSecondsByTier: { ...DEFAULT_TIER_SECONDS },
  giftSubSeconds: 60,
  bitsPerChunk: 100,
  secondsPerBitsChunk: 30,
  followSeconds: 0,
  raidSeconds: 0,
  eventsEnabled: {
    sub: true,
    resub: true,
    gift: true,
    bits: true,
    follow: false,
    raid: false,
  },
  /** Optional wall-clock cap (epoch ms); 0 = disabled */
  maxEndAtMs: 0,
  multiplier: 1,
  multiplierExpiresAtMs: 0,
  textColor: '#ffffff',
  accentColor: '#9146ff',
  backgroundColor: 'rgba(12, 16, 24, 0.82)',
  fontScale: 1,
  showLabel: true,
  labelText: 'SUBATHON',
  matchTheme: false,
  positionX: 50,
  positionY: 12,
});

function coerceNumber(value, fallback) {
  if (value === null || value === undefined || value === '') return fallback;
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

function coerceTierMap(raw, fallback) {
  const out = { ...fallback };
  if (raw && typeof raw === 'object') {
    for (const tier of ['1000', '2000', '3000']) {
      if (raw[tier] !== undefined) out[tier] = Math.max(0, coerceNumber(raw[tier], out[tier]));
    }
  }
  return out;
}

function migrateSubathonConfig(raw) {
  const base = {
    ...DEFAULT_SUBATHON_CONFIG,
    ...(raw && typeof raw === 'object' ? raw : {}),
  };
  base.remainingMs = Math.max(0, coerceNumber(base.remainingMs, DEFAULT_SUBATHON_CONFIG.remainingMs));
  base.startDurationMs = Math.max(0, coerceNumber(base.startDurationMs, DEFAULT_SUBATHON_CONFIG.startDurationMs));
  base.runAnchorMs = coerceNumber(base.runAnchorMs, 0);
  base.runAnchorRemainingMs = Math.max(0, coerceNumber(base.runAnchorRemainingMs, base.remainingMs));
  base.giftSubSeconds = Math.max(0, coerceNumber(base.giftSubSeconds, 60));
  base.bitsPerChunk = Math.max(1, coerceNumber(base.bitsPerChunk, 100));
  base.secondsPerBitsChunk = Math.max(0, coerceNumber(base.secondsPerBitsChunk, 30));
  base.followSeconds = Math.max(0, coerceNumber(base.followSeconds, 0));
  base.raidSeconds = Math.max(0, coerceNumber(base.raidSeconds, 0));
  base.maxEndAtMs = Math.max(0, coerceNumber(base.maxEndAtMs, 0));
  base.multiplier = Math.max(1, coerceNumber(base.multiplier, 1));
  base.multiplierExpiresAtMs = coerceNumber(base.multiplierExpiresAtMs, 0);
  base.fontScale = Math.max(0.5, Math.min(2.5, coerceNumber(base.fontScale, 1)));
  base.positionX = coerceNumber(base.positionX, 50);
  base.positionY = coerceNumber(base.positionY, 12);
  base.subSecondsByTier = coerceTierMap(base.subSecondsByTier, DEFAULT_SUBATHON_CONFIG.subSecondsByTier);
  base.resubSecondsByTier = coerceTierMap(base.resubSecondsByTier, DEFAULT_SUBATHON_CONFIG.resubSecondsByTier);
  const ev = base.eventsEnabled && typeof base.eventsEnabled === 'object' ? base.eventsEnabled : {};
  base.eventsEnabled = {
    sub: ev.sub !== false,
    resub: ev.resub !== false,
    gift: ev.gift !== false,
    bits: ev.bits !== false,
    follow: !!ev.follow,
    raid: !!ev.raid,
  };
  const state = String(base.timerState || 'idle').toLowerCase();
  base.timerState = state === 'running' || state === 'paused' ? state : 'idle';
  return base;
}

function getActiveMultiplier(config, now = Date.now()) {
  const mult = coerceNumber(config.multiplier, 1);
  const exp = coerceNumber(config.multiplierExpiresAtMs, 0);
  if (mult <= 1) return 1;
  if (exp > 0 && now > exp) return 1;
  return mult;
}

function resolveRemainingMs(config, now = Date.now()) {
  const cfg = migrateSubathonConfig(config);
  if (cfg.timerState === 'running' && cfg.runAnchorMs > 0) {
    const elapsed = Math.max(0, now - cfg.runAnchorMs);
    return Math.max(0, cfg.runAnchorRemainingMs - elapsed);
  }
  return Math.max(0, cfg.remainingMs);
}

function formatDurationMs(ms) {
  const totalSec = Math.max(0, Math.ceil(ms / 1000));
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  const pad = (n) => String(n).padStart(2, '0');
  if (h > 0) return `${h}:${pad(m)}:${pad(s)}`;
  return `${m}:${pad(s)}`;
}

function tierKey(event) {
  const t = event && (event.tier || event.sub_plan || event.plan);
  const s = String(t || '1000');
  if (s === '2' || s === '2000') return '2000';
  if (s === '3' || s === '3000') return '3000';
  return '1000';
}

function giftCount(event) {
  const n = coerceNumber(event && (event.total ?? event.mass_gift_count ?? event.count), 1);
  return Math.max(1, Math.floor(n));
}

/**
 * @returns {number} seconds to add (before multiplier applied inside service)
 */
function baseExtensionSecondsForEvent(eventType, event, config) {
  const cfg = migrateSubathonConfig(config);
  const ev = cfg.eventsEnabled;
  const tier = tierKey(event);

  if (eventType === 'channel.subscribe') {
    if (event && event.is_gift === true) {
      if (!ev.gift) return 0;
      return cfg.giftSubSeconds * giftCount(event);
    }
    const months = coerceNumber(event && event.cumulative_months, 1);
    if (months > 1) {
      if (!ev.resub) return 0;
      return cfg.resubSecondsByTier[tier] ?? cfg.resubSecondsByTier['1000'];
    }
    if (!ev.sub) return 0;
    return cfg.subSecondsByTier[tier] ?? cfg.subSecondsByTier['1000'];
  }
  if (eventType === 'channel.subscription.message') {
    if (!ev.resub) return 0;
    return cfg.resubSecondsByTier[tier] ?? cfg.resubSecondsByTier['1000'];
  }
  if (eventType === 'channel.subscription.gift') {
    if (!ev.gift) return 0;
    return cfg.giftSubSeconds * giftCount(event);
  }
  if (eventType === 'channel.cheer') {
    if (!ev.bits) return 0;
    const bits = coerceNumber(event && event.bits, 0);
    if (bits <= 0) return 0;
    const chunks = Math.floor(bits / cfg.bitsPerChunk);
    return chunks * cfg.secondsPerBitsChunk;
  }
  if (eventType === 'channel.follow' || eventType === 'poll.follow') {
    if (!ev.follow) return 0;
    return cfg.followSeconds;
  }
  if (eventType === 'channel.raid') {
    if (!ev.raid) return 0;
    return cfg.raidSeconds;
  }
  return 0;
}

function buildSubathonBroadcastData(config, extras = {}, now = Date.now()) {
  const cfg = migrateSubathonConfig(config);
  const remainingMs = resolveRemainingMs(cfg, now);
  const mult = getActiveMultiplier(cfg, now);
  return {
    remainingMs,
    formatted: formatDurationMs(remainingMs),
    timerState: cfg.timerState,
    multiplier: mult,
    multiplierActive: mult > 1,
    maxEndAtMs: cfg.maxEndAtMs || 0,
    config: cfg,
    ...extras,
  };
}

function applyMaxEndCap(remainingMs, addMs, maxEndAtMs, now = Date.now()) {
  if (!maxEndAtMs || maxEndAtMs <= now) return { remainingMs: remainingMs + addMs, addedMs: addMs };
  const capRemaining = Math.max(0, maxEndAtMs - now);
  const next = Math.min(capRemaining, remainingMs + addMs);
  return { remainingMs: next, addedMs: Math.max(0, next - remainingMs) };
}

module.exports = {
  DEFAULT_SUBATHON_CONFIG,
  DEFAULT_TIER_SECONDS,
  migrateSubathonConfig,
  getActiveMultiplier,
  resolveRemainingMs,
  formatDurationMs,
  baseExtensionSecondsForEvent,
  buildSubathonBroadcastData,
  applyMaxEndCap,
  tierKey,
};