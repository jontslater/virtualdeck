'use strict';

const { EventEmitter } = require('events');
const { extractJoinCommand, makeUserKey } = require('./message');

const PLATFORM_LABELS = { twitch: 'Twitch', tiktok: 'TikTok', youtube: 'YouTube' };

function platformLabel(platform) {
  return PLATFORM_LABELS[platform] || String(platform || '');
}

/** "Name (YouTube)" */
function formatWinner(winner) {
  if (!winner) return '';
  return `${winner.displayName || winner.user} (${platformLabel(winner.platform)})`;
}

function normalizeAnswer(text) {
  return String(text || '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Game-agnostic guess stream fed by the unified chat stream.
 *
 * By default every plain (non-command) message is a guess. Games that need
 * signup pass `requireJoin: true`, which limits guesses to users who sent !join.
 * Emits `guess`, `join`, and `winner`.
 */
function createGuessStream(options = {}) {
  const emitter = new EventEmitter();
  const now = options.now || Date.now;
  const rateLimitMs = options.rateLimitMs != null ? options.rateLimitMs : 1000;
  const dedupeMs = options.dedupeMs != null ? options.dedupeMs : 10000;
  const requireJoin = Boolean(options.requireJoin);
  const maxUsers = options.maxUsers || 5000;

  const roster = new Map();
  const users = new Map();
  let isCorrect = null;
  let winner = null;

  /** Start a first-correct-answer round. `answer` is a string, list, or predicate. */
  function startRound(answer) {
    users.clear();
    winner = null;
    if (typeof answer === 'function') {
      isCorrect = answer;
    } else {
      const accepted = new Set([].concat(answer).map(normalizeAnswer).filter(Boolean));
      isCorrect = (guess) => accepted.has(guess.normalized);
    }
  }

  function endRound() {
    isCorrect = null;
  }

  function handle(msg) {
    const userKey = msg.userKey || makeUserKey(msg.platform, msg.user);
    const player = {
      userKey,
      user: msg.user,
      displayName: msg.displayName || msg.user,
      platform: msg.platform,
      platformLabel: platformLabel(msg.platform),
    };

    const join = extractJoinCommand(msg.message);
    if (join) {
      if (roster.has(userKey)) return { accepted: false, reason: 'already-joined' };
      const entry = { ...player, arg: join.arg, joinedAt: now() };
      roster.set(userKey, entry);
      emitter.emit('join', entry);
      return { accepted: false, reason: 'joined', player: entry };
    }

    const text = String(msg.message || '').trim();
    // Allow !vote for This or That / Call It while still rejecting other commands.
    const voteCmd = text.match(/^!vote\s+(.+)$/i);
    if (!text) return { accepted: false, reason: 'not-plain-message' };
    if (text.startsWith('!') && !voteCmd) return { accepted: false, reason: 'not-plain-message' };
    if (requireJoin && !roster.has(userKey)) return { accepted: false, reason: 'not-joined' };

    const at = now();
    const original = voteCmd ? String(voteCmd[1]).trim() : text;
    const normalized = normalizeAnswer(original) || original.toLowerCase();
    const seen = users.get(userKey) || { lastAt: -Infinity, recent: new Map() };
    if (at - seen.lastAt < rateLimitMs) return { accepted: false, reason: 'rate-limited' };
    for (const [key, when] of seen.recent) {
      if (at - when >= dedupeMs) seen.recent.delete(key);
    }
    if (seen.recent.has(normalized)) return { accepted: false, reason: 'duplicate' };

    seen.lastAt = at;
    seen.recent.set(normalized, at);
    users.delete(userKey);
    users.set(userKey, seen);
    if (users.size > maxUsers) users.delete(users.keys().next().value);

    const guess = {
      ...player,
      text: original,
      original,
      normalized,
      at,
      timestamp: msg.timestamp,
      platformTimestamp: msg.platformTimestamp || msg.timestamp,
      simulated: Boolean(msg.simulated),
    };
    emitter.emit('guess', guess);

    // Synchronous check in arrival order, so the first correct answer on any platform wins.
    if (isCorrect && !winner && isCorrect(guess)) {
      winner = { ...guess, label: formatWinner(guess) };
      isCorrect = null;
      emitter.emit('winner', winner);
      return { accepted: true, guess, won: true, winner };
    }
    return { accepted: true, guess, won: false };
  }

  return {
    handle,
    startRound,
    endRound,
    getWinner: () => winner,
    getRoster: () => [...roster.values()],
    clearRoster: () => roster.clear(),
    on: emitter.on.bind(emitter),
    off: emitter.off.bind(emitter),
  };
}

module.exports = { createGuessStream, formatWinner, platformLabel, normalizeAnswer };
