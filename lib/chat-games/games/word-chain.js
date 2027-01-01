
'use strict';

const { EventEmitter } = require('events');
const { normalizeAnswer } = require('../guess-stream');

function createWordChainGame(deps = {}) {
  const emitter = new EventEmitter();
  let round = null;
  let windowTimer = null;

  function windowMs() { return Math.max(15000, Number(deps.getWindowMs?.() ?? 20000)); }

  function publish(action) {
    const snap = getState();
    emitter.emit('update', { ...snap, action });
    return snap;
  }

  function clearTimer() {
    if (windowTimer) clearInterval(windowTimer);
    windowTimer = null;
  }

  function allowedWord(w) {
    if (!/^[a-z]{2,20}$/.test(w)) return false;
    const cat = round?.category;
    if (!cat || cat === 'any') {
      const common = deps.getCommonWords?.();
      if (common && common.length && !common.includes(w)) {
        // still allow if short dictionary not loaded
        return w.length >= 3;
      }
      return true;
    }
    const list = deps.getCategoryWords?.(cat) || [];
    return list.includes(w);
  }

  function pickWindowWinner() {
    if (!round || round.status !== 'active') return;
    const cands = round.windowCandidates;
    round.windowCandidates = [];
    if (!cands.length) {
      round.misses += 1;
      if (round.misses >= 3) {
        round.status = 'revealed';
        clearTimer();
      }
      publish('miss');
      return;
    }
    // Prefer earliest platform timestamp
    cands.sort((a, b) => (a.platformTimestamp || a.at) - (b.platformTimestamp || b.at));
    const win = cands[0];
    round.chain.push(win.word);
    round.used.add(win.word);
    round.lastLetter = win.word[win.word.length - 1];
    round.misses = 0;
    deps.leaderboard?.recordPoints({
      platform: win.platform, user: win.user, displayName: win.displayName,
      points: 5, gameId: 'word-chain',
    });
    if (round.goal && round.chain.length >= round.goal) {
      round.status = 'revealed';
      round.won = true;
      clearTimer();
    }
    publish('link');
  }

  function start(opts = {}) {
    clearTimer();
    const seed = normalizeAnswer(opts.seed || 'stream').replace(/\s+/g, '') || 'stream';
    round = {
      status: 'active',
      roundId: (round?.roundId || 0) + 1,
      category: opts.category || 'any',
      chain: [seed],
      used: new Set([seed]),
      lastLetter: seed[seed.length - 1],
      windowCandidates: [],
      misses: 0,
      goal: Number(opts.goal || 0) || 0,
      won: false,
      relayPlatform: opts.relayPlatform || null,
    };
    windowTimer = setInterval(pickWindowWinner, windowMs());
    if (typeof windowTimer.unref === 'function') windowTimer.unref();
    return { success: true, state: publish('start') };
  }

  function handleGuess(guess) {
    if (!round || round.status !== 'active') return { accepted: false, reason: 'inactive' };
    if (round.relayPlatform && guess.platform !== round.relayPlatform) {
      return { accepted: false, reason: 'not-your-turn' };
    }
    const w = normalizeAnswer(guess.normalized || guess.text).replace(/\s+/g, '');
    if (!allowedWord(w)) return { accepted: false, reason: 'invalid' };
    if (round.used.has(w)) return { accepted: false, reason: 'repeat' };
    if (w[0] !== round.lastLetter) return { accepted: false, reason: 'letter' };
    // one candidate per user per window
    if (round.windowCandidates.some((c) => c.userKey === guess.userKey)) return { accepted: false, reason: 'cap' };
    round.windowCandidates.push({
      word: w, userKey: guess.userKey, user: guess.user, displayName: guess.displayName,
      platform: guess.platform, at: guess.at, platformTimestamp: guess.platformTimestamp,
    });
    publish('candidate');
    return { accepted: true };
  }

  function setRelayPlatform(platform) {
    if (round) round.relayPlatform = platform || null;
    publish('relay');
    return { success: true, state: getState() };
  }

  function getState() {
    if (!round) return { id: 'word-chain', label: 'Word Chain', status: 'idle', hideAnswers: false, overlay: { kind: 'word-chain', chain: [] } };
    return {
      id: 'word-chain', label: 'Word Chain', status: round.status, roundId: round.roundId, hideAnswers: false,
      overlay: {
        kind: 'word-chain',
        chain: round.chain.slice(-12),
        nextLetter: round.lastLetter?.toUpperCase(),
        category: round.category,
        candidates: round.windowCandidates.length,
        goal: round.goal,
        won: round.won,
        relayPlatform: round.relayPlatform,
      },
      teaser: [],
    };
  }

  function reveal() { if (round) { round.status = 'revealed'; clearTimer(); } return { success: true, state: publish('reveal') }; }
  function end() { clearTimer(); round = null; return { success: true, state: publish('end') }; }
  function skip(opts) { end(); return start(opts); }

  function getTestHints() {
    if (!round) return null;
    const letter = round.lastLetter || 's';
    const common = (deps.getCommonWords?.() || []).filter((w) => w[0] === letter).slice(0, 12);
    const fallback = ['stream', 'moon', 'nest', 'tide', 'echo', 'ocean', 'night', 'tree'].filter((w) => w[0] === letter);
    return { type: 'answers', answers: common.length ? common : fallback };
  }

  return { id: 'word-chain', start, skip, reveal, end, handleGuess, setRelayPlatform, getTestHints, getState, on: emitter.on.bind(emitter), off: emitter.off.bind(emitter) };
}

module.exports = { createWordChainGame };
