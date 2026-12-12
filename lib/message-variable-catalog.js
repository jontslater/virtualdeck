/**
 * Variable lists for the + Variable picker (plain {token} insertion only).
 */

const TWITCH_GENERAL = [
  { token: 'username', description: 'Twitch username (lowercase)' },
  { token: 'display_name', description: 'Display name (proper casing)' },
  { token: 'user', description: 'Alias for username' },
  { token: 'socials', description: 'Your social links from Preferences' },
];

const DAILY_CHECKIN = [
  { token: 'username', description: 'Viewer who checked in' },
  { token: 'display_name', description: 'Viewer display name' },
  { token: 'total_checkins', description: 'Lifetime check-in count for this viewer' },
  { token: 'streak', description: 'Current check-in streak (if enabled)' },
];

const COUNTER_MESSAGE = [
  { token: 'count', description: 'Current counter value after trigger' },
  { token: 'streamer', description: 'Your Twitch channel name' },
  { token: 'user', description: 'Viewer who triggered the counter' },
  { token: 'counter', description: 'Counter display name' },
];

const ALERT_TEXT = [
  { token: 'username', description: 'Twitch username' },
  { token: 'display_name', description: 'Display name' },
  { token: 'user', description: 'Alias for username' },
  { token: 'tier', description: 'Sub tier (e.g. 1000, 2000)' },
  { token: 'months', description: 'Cumulative sub months' },
  { token: 'viewers', description: 'Raid viewer count' },
  { token: 'bits', description: 'Bits amount' },
  { token: 'message', description: 'User message or redeem input' },
  { token: 'reward', description: 'Channel point reward title' },
  { token: 'recipient', description: 'Gift sub recipient' },
  { token: 'count', description: 'Gift count or similar' },
  { token: 'total_checkins', description: 'Daily check-in total (daily-checkin alerts)' },
  { token: 'streak', description: 'Check-in streak' },
  { token: 'socials', description: 'Social links from Preferences' },
];

const SPEAK_TTS = [
  { token: 'user', description: 'Triggered user or target' },
  { token: 'username', description: 'Twitch username' },
  { token: 'display_name', description: 'Display name' },
];

const COMMERCIAL_CHAT = [
  { token: 'user', description: 'Viewer who ran the command (if applicable)' },
];

const CATALOGS = {
  'counter-message': COUNTER_MESSAGE,
  'daily-checkin-chat': DAILY_CHECKIN,
  'daily-checkin-already': DAILY_CHECKIN,
  'alert-text': ALERT_TEXT,
  'alert-tts': ALERT_TEXT,
  'speak-tts': SPEAK_TTS,
  'commercial-chat': COMMERCIAL_CHAT,
  'twitch-general': TWITCH_GENERAL,
};

function getVariablesForCatalog(catalogId) {
  return CATALOGS[catalogId] ? CATALOGS[catalogId].slice() : [];
}

module.exports = {
  CATALOGS,
  getVariablesForCatalog,
  TWITCH_GENERAL,
  DAILY_CHECKIN,
  COUNTER_MESSAGE,
  ALERT_TEXT,
};