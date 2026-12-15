/**
 * Vercel serverless: GET /api/stats
 * Password-protected aggregate view (daily actives, new installs, D1/D7/D30 retention).
 * Does not expose install ids, IPs, or user agents.
 */

const { redisConfigured, loadUsageWindow } = require('../lib/usage-stats-redis');
const { listDaysEndingAt, aggregateUsageStats } = require('../lib/usage-stats-aggregate');

function utcToday() {
  return new Date().toISOString().slice(0, 10);
}

function readPassword(req) {
  const header = req.headers['x-usage-stats-password'] || req.headers['authorization'] || '';
  const raw = Array.isArray(header) ? header[0] : String(header);
  if (/^Bearer\s+/i.test(raw)) {
    return raw.replace(/^Bearer\s+/i, '').trim();
  }
  if (req.query && req.query.password) {
    return String(req.query.password);
  }
  return raw.trim();
}

module.exports = async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  res.setHeader(
    'Access-Control-Allow-Headers',
    'Content-Type, Accept, Authorization, X-Usage-Stats-Password',
  );
  if (req.method === 'OPTIONS') {
    res.statusCode = 204;
    res.end();
    return;
  }
  if (req.method !== 'GET') {
    res.statusCode = 405;
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ ok: false, error: 'Method not allowed' }));
    return;
  }

  const expected = String(process.env.USAGE_STATS_PASSWORD || '').trim();
  if (!expected) {
    res.statusCode = 500;
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ ok: false, error: 'Stats password is not configured.' }));
    return;
  }
  if (readPassword(req) !== expected) {
    res.statusCode = 401;
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ ok: false, error: 'Unauthorized' }));
    return;
  }

  if (!redisConfigured()) {
    res.statusCode = 500;
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ ok: false, error: 'Usage stats storage is not configured.' }));
    return;
  }

  const endDay = utcToday();
  const days = listDaysEndingAt(endDay, 30);
  // DAU window (30) + D30 cohort lookback (30) + first-seen day itself.
  const loadDays = listDaysEndingAt(endDay, 61);

  try {
    const { activeByDay, firstSeenByInstall } = await loadUsageWindow(loadDays);
    const stats = aggregateUsageStats(activeByDay, firstSeenByInstall, endDay, 30);
    res.statusCode = 200;
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ ok: true, ...stats, daysCovered: days.length }));
  } catch (err) {
    console.error('[usage-stats]', err && err.message);
    res.statusCode = 500;
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ ok: false, error: 'Failed to load stats.' }));
  }
};
