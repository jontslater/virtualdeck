/**
 * Subathon timer defaults, migration, and time helpers.
 */

const {
  migrateSubathonAppearance,
  applySubathonSkinPreset,
  resolveSubathonBackgroundRgba,
} = require('./subathon-appearance-presets');

const TIER_KEYS = ['1000', '2000', '3000', 'prime'];

const DEFAULT_TIER_SECONDS = Object.freeze({
  '1000': 120,
  '2000': 240,
  '3000': 600,
  prime: 60,
});

const DEFAULT_GIFT_TIER_SECONDS = Object.freeze({
  '1000': 60,
  '2000': 120,
  '3000': 300,
  prime: 45,
});

const DEFAULT_SUBATHON_CONFIG = Object.freeze({
  enabled: true,
  timerState: 'idle',
  remainingMs: 4 * 60 * 60 * 1000,
  runAnchorMs: 0,
  runAnchorRemainingMs: 0,
  startDurationMs: 4 * 60 * 60 * 1000,
  subSecondsByTier: { ...DEFAULT_TIER_SECONDS },
  resubSecondsByTier: { ...DEFAULT_TIER_SECONDS },
  giftSubSecondsByTier: { ...DEFAULT_GIFT_TIER_SECONDS },
  /** @deprecated migrated into giftSubSecondsByTier */
  giftSubSeconds: 60,
  bitsPerChunk: 100,
  secondsPerBitsChunk: 30,
  bitsMinimumBits: 0,
  followSeconds: 30,
  raidSeconds: 120,
  eventsEnabled: {
    sub: true,
    resub: true,
    gift: true,
    bits: true,
    follow: false,
    raid: false,
  },
  maxEndAtMs: 0,
  multiplier: 1,
  multiplierExpiresAtMs: 0,
  skinPreset: 'default',
  layoutStyle: 'boxed',
  fontFamily: "'Segoe UI', system-ui, sans-serif",
  fontSizePx: 72,
  fontScale: 1,
  textColor: '#ffffff',
  accentColor: '#9146ff',
  borderColor: '#9146ff',
  backgroundColor: '#0c1018',
  backgroundOpacity: 82,
  backgroundTransparent: false,
  timeFormat: 'auto',
  showLabel: true,
  labelText: 'SUBATHON',
  bumpColor: '#9146ff',
  bumpAnimation: true,
  bumpAnimationStyle: 'float',
  addTimeSoundEnabled: false,
  addTimeSoundPath: '',
  addTimeSoundVolume: 0.7,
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
    for (const tier of TIER_KEYS) {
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
  base.bitsPerChunk = Math.max(1, coerceNumber(base.bitsPerChunk, 100));
  base.secondsPerBitsChunk = Math.max(0, coerceNumber(base.secondsPerBitsChunk, 30));
  base.bitsMinimumBits = Math.max(0, coerceNumber(base.bitsMinimumBits, 0));
  base.followSeconds = Math.max(0, coerceNumber(base.followSeconds, 30));
  base.raidSeconds = Math.max(0, coerceNumber(base.raidSeconds, 120));
  base.maxEndAtMs = Math.max(0, coerceNumber(base.maxEndAtMs, 0));
  base.multiplier = Math.max(1, coerceNumber(base.multiplier, 1));
  base.multiplierExpiresAtMs = coerceNumber(base.multiplierExpiresAtMs, 0);
  base.fontScale = Math.max(0.5, Math.min(2.5, coerceNumber(base.fontScale, 1)));
  base.positionX = coerceNumber(base.positionX, 50);
  base.positionY = coerceNumber(base.positionY, 12);
  base.subSecondsByTier = coerceTierMap(base.subSecondsByTier, DEFAULT_SUBATHON_CONFIG.subSecondsByTier);
  base.resubSecondsByTier = coerceTierMap(base.resubSecondsByTier, DEFAULT_SUBATHON_CONFIG.resubSecondsByTier);
  if (!base.giftSubSecondsByTier || typeof base.giftSubSecondsByTier !== 'object') {
    const legacy = Math.max(0, coerceNumber(base.giftSubSeconds, 60));
    base.giftSubSecondsByTier = {};
    for (const tier of TIER_KEYS) {
      base.giftSubSecondsByTier[tier] = legacy;
    }
  }
  base.giftSubSecondsByTier = coerceTierMap(
    base.giftSubSecondsByTier,
    DEFAULT_SUBATHON_CONFIG.giftSubSecondsByTier,
  );
  base.giftSubSeconds = base.giftSubSecondsByTier['1000'];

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

  const migrated = migrateSubathonAppearance(base);
  migrated.resolvedBackground = resolveSubathonBackgroundRgba(migrated);
  return migrated;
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

function formatDurationMs(ms, timeFormat = 'auto') {
  const totalSec = Math.max(0, Math.ceil(ms / 1000));
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  const pad = (n) => String(n).padStart(2, '0');
  if (timeFormat === 'hms') return `${pad(h)}:${pad(m)}:${pad(s)}`;
  if (h > 0) return `${h}:${pad(m)}:${pad(s)}`;
  return `${m}:${pad(s)}`;
}

function tierKey(event) {
  if (event && (event.is_prime === true || event.prime === true)) return 'prime';
  const t = event && (event.tier || event.sub_plan || event.plan);
  const s = String(t || '1000');
  if (s === '2' || s === '2000') return '2000';
  if (s === '3' || s === '3000') return '3000';
  if (String(s).toLowerCase() === 'prime') return 'prime';
  return '1000';
}

function giftCount(event) {
  const n = coerceNumber(event && (event.total ?? event.mass_gift_count ?? event.count), 1);
  return Math.max(1, Math.floor(n));
}

function tierSeconds(map, tier) {
  return map[tier] ?? map['1000'] ?? 0;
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
      return tierSeconds(cfg.giftSubSecondsByTier, tier) * giftCount(event);
    }
    const months = coerceNumber(event && event.cumulative_months, 1);
    if (months > 1) {
      if (!ev.resub) return 0;
      return tierSeconds(cfg.resubSecondsByTier, tier);
    }
    if (!ev.sub) return 0;
    return tierSeconds(cfg.subSecondsByTier, tier);
  }
  if (eventType === 'channel.subscription.message') {
    if (!ev.resub) return 0;
    return tierSeconds(cfg.resubSecondsByTier, tier);
  }
  if (eventType === 'channel.subscription.gift') {
    if (!ev.gift) return 0;
    return tierSeconds(cfg.giftSubSecondsByTier, tier) * giftCount(event);
  }
  if (eventType === 'channel.cheer') {
    if (!ev.bits) return 0;
    const bits = coerceNumber(event && event.bits, 0);
    if (bits <= 0) return 0;
    if (cfg.bitsMinimumBits > 0 && bits < cfg.bitsMinimumBits) return 0;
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
  const goalMs = Math.max(1, cfg.startDurationMs || remainingMs || 1);
  return {
    remainingMs,
    formatted: formatDurationMs(remainingMs, cfg.timeFormat),
    progress: Math.min(1, remainingMs / goalMs),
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
  DEFAULT_GIFT_TIER_SECONDS,
  TIER_KEYS,
  migrateSubathonConfig,
  getActiveMultiplier,
  resolveRemainingMs,
  formatDurationMs,
  baseExtensionSecondsForEvent,
  buildSubathonBroadcastData,
  applyMaxEndCap,
  tierKey,
  applySubathonSkinPreset,
};