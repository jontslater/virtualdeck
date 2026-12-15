const fetch = require('node-fetch');
const {
  USAGE_STATS_PAYLOAD_KEYS,
  USAGE_STATS_PING_TIMEOUT_MS,
} = require('./constants');
const { getUsageStatsPingUrl, isUsageStatsEndpointConfigured } = require('./config');

/**
 * Build the exact ping body. Only the five allowed fields.
 * @param {object} usageStats
 * @param {{ appVersion?: string, platform?: string, proLicense?: boolean }} meta
 * @returns {{ ok: boolean, payload?: object, error?: string }}
 */
function buildUsageStatsPayload(usageStats, meta = {}) {
  const state = usageStats && typeof usageStats === 'object' ? usageStats : {};
  const installId = String(state.installId || '').trim();
  const firstRunDay = String(state.firstRunDay || '').trim();
  if (!installId) {
    return { ok: false, error: 'Missing installId' };
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(firstRunDay)) {
    return { ok: false, error: 'Invalid firstRunDay' };
  }
  const payload = {
    installId,
    appVersion: String(meta.appVersion || 'unknown'),
    platform: String(meta.platform || process.platform),
    firstRunDay,
    proLicense: Boolean(meta.proLicense),
  };
  const keys = Object.keys(payload).sort();
  const expected = [...USAGE_STATS_PAYLOAD_KEYS].sort();
  if (keys.length !== expected.length || keys.some((k, i) => k !== expected[i])) {
    return { ok: false, error: 'Unexpected payload keys' };
  }
  return { ok: true, payload };
}

/**
 * Fire-and-forget friendly POST. Failures are soft.
 * @param {object} payload
 * @param {object} [opts]
 * @returns {Promise<{ ok: boolean, error?: string, statusCode?: number }>}
 */
async function postUsageStatsPing(payload, opts = {}) {
  if (!isUsageStatsEndpointConfigured()) {
    return { ok: false, error: 'Usage stats endpoint is not configured.' };
  }
  const url = String(opts.url || getUsageStatsPingUrl()).trim();
  const timeoutMs =
    typeof opts.timeoutMs === 'number' ? opts.timeoutMs : USAGE_STATS_PING_TIMEOUT_MS;
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = controller
    ? setTimeout(() => {
        try {
          controller.abort();
        } catch (_) {
          /* ignore */
        }
      }, timeoutMs)
    : null;
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        'User-Agent': 'VirtualDeck-UsageStats/1',
      },
      body: JSON.stringify(payload),
      signal: controller ? controller.signal : undefined,
    });
    if (!res.ok) {
      return { ok: false, error: `HTTP ${res.status}`, statusCode: res.status };
    }
    return { ok: true, statusCode: res.status };
  } catch (err) {
    const msg = err && err.name === 'AbortError' ? 'Request timed out.' : err && err.message;
    return { ok: false, error: msg || 'Network error' };
  } finally {
    if (timer) clearTimeout(timer);
  }
}

module.exports = {
  buildUsageStatsPayload,
  postUsageStatsPing,
  USAGE_STATS_PAYLOAD_KEYS,
};
