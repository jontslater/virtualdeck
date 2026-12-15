/**
 * Minimal Upstash Redis REST client (no npm dependency).
 * Env: UPSTASH_REDIS_REST_URL, UPSTASH_REDIS_REST_TOKEN
 */

const ACTIVE_TTL_SECONDS = 60 * 24 * 60 * 60; // ~60 days
const FIRST_TTL_SECONDS = 400 * 24 * 60 * 60; // ~400 days

function redisConfigured() {
  return Boolean(
    String(process.env.UPSTASH_REDIS_REST_URL || '').trim() &&
      String(process.env.UPSTASH_REDIS_REST_TOKEN || '').trim(),
  );
}

async function redisCommand(args) {
  const url = String(process.env.UPSTASH_REDIS_REST_URL || '').trim();
  const token = String(process.env.UPSTASH_REDIS_REST_TOKEN || '').trim();
  if (!url || !token) {
    throw new Error('Upstash Redis is not configured');
  }
  const res = await fetch(`${url.replace(/\/$/, '')}`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(args),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || data.error) {
    throw new Error(data.error || `Redis HTTP ${res.status}`);
  }
  return data.result;
}

function activeKey(day) {
  return `vd:usage:active:${day}`;
}

function firstKey(installId) {
  return `vd:usage:first:${installId}`;
}

/**
 * Record a daily ping. Does not store IP or user-agent.
 * @param {string} installId
 * @param {string} day YYYY-MM-DD (UTC receipt day)
 */
async function recordUsagePing(installId, day) {
  await redisCommand(['SADD', activeKey(day), installId]);
  await redisCommand(['EXPIRE', activeKey(day), String(ACTIVE_TTL_SECONDS)]);
  const existing = await redisCommand(['GET', firstKey(installId)]);
  if (!existing) {
    await redisCommand(['SET', firstKey(installId), day, 'EX', String(FIRST_TTL_SECONDS)]);
  }
  return { firstSeenDay: existing || day, created: !existing };
}

/**
 * Load active sets + first-seen map for aggregation window.
 * @param {string[]} days
 * @returns {Promise<{ activeByDay: Map<string, Set<string>>, firstSeenByInstall: Map<string, string> }>}
 */
async function loadUsageWindow(days) {
  const activeByDay = new Map();
  const installIds = new Set();
  for (const day of days) {
    const members = (await redisCommand(['SMEMBERS', activeKey(day)])) || [];
    const set = new Set(Array.isArray(members) ? members.map(String) : []);
    activeByDay.set(day, set);
    for (const id of set) installIds.add(id);
  }
  const firstSeenByInstall = new Map();
  for (const id of installIds) {
    const first = await redisCommand(['GET', firstKey(id)]);
    if (first) firstSeenByInstall.set(id, String(first));
  }
  // Also include installs first-seen in window that may not be in active sets yet
  // (covered when they ping). For newInstalls accuracy, scan first keys is expensive;
  // we approximate from active members' first-seen. New installs always ping on day 1
  // so they appear in that day's active set.
  return { activeByDay, firstSeenByInstall };
}

module.exports = {
  redisConfigured,
  redisCommand,
  recordUsagePing,
  loadUsageWindow,
  activeKey,
  firstKey,
  ACTIVE_TTL_SECONDS,
  FIRST_TTL_SECONDS,
};
