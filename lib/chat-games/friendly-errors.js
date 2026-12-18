'use strict';

const FRIENDLY_TIKTOK_NOT_FOUND = 'User not found or not currently live on TikTok.';

/**
 * Collapse noisy TikTok / Euler connector errors into short streamer-facing copy.
 */
function friendlyTikTokError(raw) {
  const text = String(raw || '').trim();
  if (!text) return '';

  const lower = text.toLowerCase();
  const looksMissing =
    lower.includes('user_not_found') ||
    lower.includes('19881007') ||
    lower.includes('user not found') ||
    lower.includes('not currently live') ||
    lower.includes('live has ended') ||
    lower.includes('room_id') ||
    lower.includes('room id') ||
    (lower.includes('euler') && (lower.includes('401') || lower.includes('business'))) ||
    (lower.includes('http 401') && lower.includes('euler')) ||
    (lower.includes('401') && (lower.includes('stream') || lower.includes('sign')));

  if (looksMissing) return FRIENDLY_TIKTOK_NOT_FOUND;

  // Strip oversized dumps / stack-ish noise
  if (text.length > 180 || text.includes('\n') || text.includes('{')) {
    if (lower.includes('tiktok') || lower.includes('euler') || lower.includes('webcast')) {
      return FRIENDLY_TIKTOK_NOT_FOUND;
    }
    return 'Could not connect to TikTok LIVE. Check the username and try again.';
  }

  return text;
}

module.exports = {
  FRIENDLY_TIKTOK_NOT_FOUND,
  friendlyTikTokError,
};
