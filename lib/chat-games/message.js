'use strict';

let seq = 0;

function nextId(prefix) {
  seq += 1;
  return `${prefix}-${Date.now()}-${seq}`;
}

/**
 * @typedef {'twitch'|'tiktok'} ChatPlatform
 * @typedef {{
 *   id: string,
 *   platform: ChatPlatform,
 *   user: string,
 *   displayName: string,
 *   message: string,
 *   timestamp: number,
 *   badges?: object,
 *   simulated?: boolean,
 * }} CombinedChatMessage
 */

/**
 * @param {object} partial
 * @returns {CombinedChatMessage}
 */
function normalizeChatMessage(partial) {
  const platform = partial.platform === 'tiktok' ? 'tiktok' : 'twitch';
  const user = String(partial.user || partial.username || 'unknown')
    .trim()
    .slice(0, 64);
  const displayName = String(partial.displayName || partial.display_name || user).trim().slice(0, 64);
  const message = String(partial.message || partial.comment || '').slice(0, 500);
  return {
    id: String(partial.id || nextId(platform)),
    platform,
    user: user || 'unknown',
    displayName: displayName || user || 'unknown',
    message,
    timestamp: Number(partial.timestamp) || Date.now(),
    badges: partial.badges && typeof partial.badges === 'object' ? partial.badges : {},
    simulated: Boolean(partial.simulated),
  };
}

/**
 * Bare single-word guess: letters only (optional trailing punctuation stripped).
 * Rejects commands (!guess), multi-word, empty, and very long tokens.
 */
function extractBareWordGuess(text) {
  const raw = String(text || '').trim();
  if (!raw || raw.startsWith('!') || /\s/.test(raw)) return null;
  const cleaned = raw.replace(/^[^\p{L}]+|[^\p{L}]+$/gu, '').toLowerCase();
  if (!cleaned || cleaned.length < 2 || cleaned.length > 24) return null;
  if (!/^[\p{L}]+$/u.test(cleaned)) return null;
  return cleaned;
}

module.exports = {
  normalizeChatMessage,
  extractBareWordGuess,
  nextId,
};
