const crypto = require('crypto');
const { USAGE_STATS_STATE_VERSION } = require('./constants');

/**
 * Local calendar day as YYYY-MM-DD.
 * @param {number|Date} [now]
 * @returns {string}
 */
function formatLocalDay(now = Date.now()) {
  const d = now instanceof Date ? now : new Date(now);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/**
 * @param {object} preferences
 * @returns {object}
 */
function getUsageStatsState(preferences) {
  const prefs = preferences && typeof preferences === 'object' ? preferences : {};
  const raw = prefs.usageStats && typeof prefs.usageStats === 'object' ? prefs.usageStats : {};
  return normalizeUsageStatsState(raw);
}

/**
 * @param {object} raw
 * @returns {object}
 */
function normalizeUsageStatsState(raw) {
  const state = raw && typeof raw === 'object' ? { ...raw } : {};
  if (state.stateVersion !== USAGE_STATS_STATE_VERSION) {
    state.stateVersion = USAGE_STATS_STATE_VERSION;
  }
  if (typeof state.enabled !== 'boolean') {
    state.enabled = true; // opt-out model: ON by default
  }
  if (!state.installId || typeof state.installId !== 'string') {
    state.installId = null;
  }
  if (!state.firstRunDay || typeof state.firstRunDay !== 'string') {
    state.firstRunDay = null;
  }
  if (!state.lastPingDay || typeof state.lastPingDay !== 'string') {
    state.lastPingDay = null;
  }
  if (typeof state.privacyNoticeShown !== 'boolean') {
    state.privacyNoticeShown = false;
  }
  return state;
}

/**
 * Ensure install id + first-run day exist (created locally, never from hardware/account).
 * @param {object} preferences
 * @param {number} [now]
 * @returns {{ preferences: object, usageStats: object, created: boolean }}
 */
function ensureUsageStatsIdentity(preferences, now = Date.now()) {
  const prefs = preferences && typeof preferences === 'object' ? { ...preferences } : {};
  const usageStats = getUsageStatsState(prefs);
  let created = false;
  if (!usageStats.installId) {
    usageStats.installId =
      typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : crypto.randomBytes(16).toString('hex').replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, '$1-$2-$3-$4-$5');
    created = true;
  }
  if (!usageStats.firstRunDay) {
    usageStats.firstRunDay = formatLocalDay(now);
    created = true;
  }
  prefs.usageStats = normalizeUsageStatsState(usageStats);
  return { preferences: prefs, usageStats: prefs.usageStats, created };
}

/**
 * @param {object} usageStats
 * @param {number} [now]
 * @returns {boolean}
 */
function shouldSendUsagePing(usageStats, now = Date.now()) {
  const state = normalizeUsageStatsState(usageStats);
  if (!state.enabled) return false;
  if (!state.installId || !state.firstRunDay) return false;
  const today = formatLocalDay(now);
  if (state.lastPingDay === today) return false;
  return true;
}

/**
 * Mark that a ping was attempted/sent for the local calendar day.
 * @param {object} preferences
 * @param {number} [now]
 * @returns {object} updated preferences
 */
function markUsagePingSent(preferences, now = Date.now()) {
  const prefs = preferences && typeof preferences === 'object' ? { ...preferences } : {};
  const usageStats = getUsageStatsState(prefs);
  usageStats.lastPingDay = formatLocalDay(now);
  prefs.usageStats = normalizeUsageStatsState(usageStats);
  return prefs;
}

/**
 * @param {object} preferences
 * @param {object} patch
 * @returns {object}
 */
function patchUsageStatsInPreferences(preferences, patch) {
  const prefs = preferences && typeof preferences === 'object' ? { ...preferences } : {};
  const next = { ...getUsageStatsState(prefs), ...(patch || {}) };
  prefs.usageStats = normalizeUsageStatsState(next);
  return prefs;
}

module.exports = {
  formatLocalDay,
  getUsageStatsState,
  normalizeUsageStatsState,
  ensureUsageStatsIdentity,
  shouldSendUsagePing,
  markUsagePingSent,
  patchUsageStatsInPreferences,
  USAGE_STATS_STATE_VERSION,
};
