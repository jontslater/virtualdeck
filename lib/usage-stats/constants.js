const USAGE_STATS_STATE_VERSION = 1;

/** Default public ping URL (no secrets). */
const DEFAULT_PING_URL = 'https://virtualdeck.app/api/ping';

/** Short timeout so a dead endpoint never slows startup. */
const USAGE_STATS_PING_TIMEOUT_MS = 5000;

/** Allowed JSON keys in the outbound ping (nothing else). */
const USAGE_STATS_PAYLOAD_KEYS = Object.freeze([
  'installId',
  'appVersion',
  'platform',
  'firstRunDay',
  'proLicense',
]);

module.exports = {
  USAGE_STATS_STATE_VERSION,
  DEFAULT_PING_URL,
  USAGE_STATS_PING_TIMEOUT_MS,
  USAGE_STATS_PAYLOAD_KEYS,
};
