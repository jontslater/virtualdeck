'use strict';

let seq = 0;

const PLATFORMS = new Set(['twitch', 'tiktok', 'youtube']);

function nextId(prefix) {
  seq += 1;
  return `${prefix}-${Date.now()}-${seq}`;
}

/**
 * @typedef {'twitch'|'tiktok'|'youtube'} ChatPlatform
 * @typedef {{
 *   id: string,
 *   platform: ChatPlatform,
 *   user: string,
 *   userKey: string,
 *   displayName: string,
 *   message: string,
 *   timestamp: number,
 *   badges?: object,
 *   gift?: null | { type: string, amount?: number, currency?: string, tier?: string },
 *   simulated?: boolean,
 * }} CombinedChatMessage
 */

function normalizePlatform(raw) {
  const p = String(raw || '').toLowerCase().trim();
  if (p === 'tiktok') return 'tiktok';
  if (p === 'youtube' || p === 'yt') return 'youtube';
  return 'twitch';
}

/**
 * Stable per-platform chatter key for rate limits / leaderboards / joins.
 * Example: `youtube:ucabcd…`
 */
function makeUserKey(platform, user) {
  const p = normalizePlatform(platform);
  return `${p}:${String(user || '').toLowerCase().trim()}`;
}

/** Accepts epoch ms, epoch seconds, or an ISO date. Returns 0 when unusable. */
function parsePlatformTime(v) {
  if (v == null || v === '') return 0;
  const n = Number(String(v));
  if (Number.isFinite(n)) return n <= 0 ? 0 : n < 1e11 ? n * 1000 : n;
  return Date.parse(v) || 0;
}

/**
 * @param {object} partial
 * @returns {CombinedChatMessage}
 */
function normalizeChatMessage(partial) {
  const platform = normalizePlatform(partial.platform);
  const user = String(partial.user || partial.username || partial.channelId || 'unknown')
    .trim()
    .slice(0, 128);
  const displayName = String(partial.displayName || partial.display_name || user).trim().slice(0, 64);
  const message = String(partial.message || partial.comment || '').slice(0, 500);
  let gift = null;
  if (partial.gift && typeof partial.gift === 'object') {
    gift = {
      type: String(partial.gift.type || 'gift'),
      amount: partial.gift.amount != null ? Number(partial.gift.amount) : undefined,
      currency: partial.gift.currency ? String(partial.gift.currency) : undefined,
      tier: partial.gift.tier ? String(partial.gift.tier) : undefined,
    };
  } else if (partial.superChat && typeof partial.superChat === 'object') {
    gift = {
      type: 'superchat',
      amount: partial.superChat.amountMicros != null
        ? Number(partial.superChat.amountMicros) / 1e6
        : Number(partial.superChat.amount) || undefined,
      currency: partial.superChat.currency || undefined,
    };
  } else if (partial.superSticker) {
    gift = { type: 'supersticker' };
  }

  const timestamp = Number(partial.timestamp) || Date.now();
  const platformTimestamp = parsePlatformTime(
    partial.platformTimestamp || partial.publishedAt || partial.createTime || partial.create_time || (partial.tags && partial.tags['tmi-sent-ts']),
  ) || timestamp;
  return {
    id: String(partial.id || nextId(platform)),
    platform,
    user: user || 'unknown',
    userKey: makeUserKey(platform, user || 'unknown'),
    displayName: displayName || user || 'unknown',
    message,
    timestamp,
    /** When the viewer sent it (YouTube publishedAt, Twitch tmi-sent-ts, TikTok createTime). */
    platformTimestamp,
    badges: partial.badges && typeof partial.badges === 'object' ? partial.badges : {},
    gift,
    simulated: Boolean(partial.simulated),
  };
}

/**
 * Bare single-word guess: letters only (optional trailing punctuation stripped).
 * Rejects commands (!guess / !join), multi-word, empty, and very long tokens.
 * Every plain chat message that is a single word registers as a guess.
 */
function extractBareWordGuess(text) {
  const raw = String(text || '').trim();
  if (!raw || raw.startsWith('!') || /\s/.test(raw)) return null;
  const cleaned = raw.replace(/^[^\p{L}]+|[^\p{L}]+$/gu, '').toLowerCase();
  if (!cleaned || cleaned.length < 2 || cleaned.length > 24) return null;
  if (!/^[\p{L}]+$/u.test(cleaned)) return null;
  return cleaned;
}

/**
 * Optional join command for games that need roster signup.
 * Accepts: !join, !join teamA
 */
function extractJoinCommand(text) {
  const raw = String(text || '').trim();
  const m = raw.match(/^!join(?:\s+(.+))?$/i);
  if (!m) return null;
  return { joined: true, arg: m[1] ? String(m[1]).trim().slice(0, 64) : null };
}

module.exports = {
  PLATFORMS,
  normalizePlatform,
  normalizeChatMessage,
  extractBareWordGuess,
  extractJoinCommand,
  makeUserKey,
  nextId,
};
