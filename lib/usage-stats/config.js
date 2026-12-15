const fs = require('fs');
const path = require('path');
const { DEFAULT_PING_URL } = require('./constants');

let cachedPackaged = null;

function readPackagedEndpointFile() {
  if (cachedPackaged !== null) return cachedPackaged;
  const filePath = path.join(__dirname, 'packaged-endpoint.json');
  try {
    if (fs.existsSync(filePath)) {
      cachedPackaged = JSON.parse(fs.readFileSync(filePath, 'utf8'));
      return cachedPackaged;
    }
  } catch (err) {
    console.warn('[UsageStats] Failed to read packaged endpoint:', err && err.message);
  }
  cachedPackaged = {};
  return cachedPackaged;
}

/**
 * Public ingest URL for anonymous usage pings (no secrets).
 * Override via VD_USAGE_STATS_PING_URL (env) or prepare-build packaged JSON.
 * @returns {string}
 */
function getUsageStatsPingUrl() {
  const fromEnv = String(process.env.VD_USAGE_STATS_PING_URL || '').trim();
  if (fromEnv) return fromEnv;
  const packaged = readPackagedEndpointFile();
  const fromPackaged = String(packaged.VD_USAGE_STATS_PING_URL || '').trim();
  if (fromPackaged) return fromPackaged;
  return DEFAULT_PING_URL;
}

function isUsageStatsEndpointConfigured() {
  return Boolean(getUsageStatsPingUrl());
}

/** Test helper: clear cached packaged JSON. */
function _resetPackagedCacheForTests() {
  cachedPackaged = null;
}

module.exports = {
  DEFAULT_PING_URL,
  getUsageStatsPingUrl,
  isUsageStatsEndpointConfigured,
  _resetPackagedCacheForTests,
};
