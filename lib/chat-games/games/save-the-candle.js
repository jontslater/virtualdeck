'use strict';

const { EventEmitter } = require('events');
const { normalizeAnswer, platformLabel } = require('../guess-stream');

const ALPHA = 'abcdefghijklmnopqrstuvwxyz';

function createSaveTheCandleGame(deps = {}) {
  const emitter = new EventEmitter();
  let round = null;
  let voteTimer = null;
  const voteEveryMs = () => Math.min(20000, Math.max(15000, Number(deps.getVoteMs?.() ?? 17000)));

  function publish(action) {
    const snap = getState();
    emitter.emit('update', { ...snap, action });
    return snap;
  }

  function pickWord(opts = {}) {
    if (opts.word) return String(opts.word).toLowerCase().replace(/[^a-z]/g, '');
    const bank = deps.getBank?.() || ['lantern', 'campfire', 'blanket', 'muffin', 'puzzle'];
    const item = bank[Math.floor(Math.random() * bank.length)];
    return String(item.word || item).toLowerCase().replace(/[^a-z]/g, '') || 'lantern';
  }

  function pattern(word, revealed) {
    return word.split('').map((ch) => (revealed.has(ch) ? ch.toUpperCase() : '_')).join(' ');
  }

  function clearVote() {
    if (voteTimer) clearInterval(voteTimer);
    voteTimer = null;
  }

  function applyTopLetter() {
    if (!round || round.status !== 'active') return;
    const tallies = round.letterVotes;
    let best = null; let bestN = 0;
    for (const [ch, voters] of tallies.entries()) {
      if (round.guessed.has(ch)) continue;
      if (voters.size > bestN) { best = ch; bestN = voters.size; }
    }
    round.letterVotes = new Map();
    if (!best) { publish('vote-tick'); return; }
    round.guessed.add(best);
    if (round.word.includes(best)) {
      round.revealed.add(best);
      if ([...round.word].every((ch) => round.revealed.has(ch))) {
        round.status = 'revealed';
        round.won = true;
        clearVote();
        for (const p of round.participants.values()) {
          deps.leaderboard?.recordPoints({ ...p, points: 10, gameId: 'save-the-candle' });
        }
      }
    } else {
      round.wrong.push(best);
      round.candle = Math.max(0, round.candle - 1);
      if (round.candle <= 0) {
        round.status = 'revealed';
        round.won = false;
        clearVote();
      }
    }
    publish('letter');
  }

  function start(opts = {}) {
    clearVote();
    const word = pickWord(opts);
    round = {
      status: 'active',
      roundId: (round?.roundId || 0) + 1,
      word,
      revealed: new Set(),
      guessed: new Set(),
      wrong: [],
      candle: Number(opts.candle || 6),
      maxCandle: Number(opts.candle || 6),
      letterVotes: new Map(),
      participants: new Map(),
      won: null,
      relayPlatform: opts.relayPlatform || null,
    };
    voteTimer = setInterval(applyTopLetter, voteEveryMs());
    if (typeof voteTimer.unref === 'function') voteTimer.unref();
    return { success: true, state: publish('start') };
  }

  function setRelayPlatform(platform) {
    if (round) round.relayPlatform = platform || null;
    publish('relay');
    return { success: true, state: getState() };
  }

  function handleGuess(guess) {
    if (!round || round.status !== 'active') return { accepted: false, reason: 'inactive' };
    if (round.relayPlatform && guess.platform !== round.relayPlatform) {
      return { accepted: false, reason: 'not-your-turn' };
    }
    const raw = String(guess.original || guess.text || '').trim();
    const lettersOnly = raw.toLowerCase().replace(/[^a-z]/g, '');
    if (!lettersOnly) return { accepted: false, reason: 'empty' };
    round.participants.set(guess.userKey, {
      platform: guess.platform, user: guess.user, displayName: guess.displayName || guess.user,
    });

    // Full-word solve attempt
    if (lettersOnly.length > 1) {
      if (lettersOnly === round.word) {
        round.revealed = new Set(round.word.split(''));
        round.status = 'revealed';
        round.won = true;
        clearVote();
        deps.leaderboard?.recordPoints({
          platform: guess.platform, user: guess.user, displayName: guess.displayName,
          points: 15, gameId: 'save-the-candle',
        });
        publish('solved');
        return { accepted: true, solved: true };
      }
      round.candle = Math.max(0, round.candle - 1);
      if (round.candle <= 0) {
        round.status = 'revealed';
        round.won = false;
        clearVote();
      }
      publish('bad-word');
      return { accepted: true, solved: false };
    }

    // Single-letter vote
    const ch = lettersOnly[0];
    if (!ALPHA.includes(ch) || round.guessed.has(ch)) return { accepted: false, reason: 'used' };
    if (!round.letterVotes.has(ch)) round.letterVotes.set(ch, new Set());
    round.letterVotes.get(ch).add(guess.userKey);
    publish('vote');
    return { accepted: true, vote: ch };
  }

  function getState() {
    if (!round) {
      return { id: 'save-the-candle', label: 'Save the Candle', status: 'idle', hideAnswers: true, overlay: { kind: 'save-the-candle' } };
    }
    const revealed = round.status === 'revealed';
    const votes = {};
    for (const [ch, set] of round.letterVotes.entries()) votes[ch] = set.size;
    return {
      id: 'save-the-candle',
      label: 'Save the Candle',
      status: round.status,
      roundId: round.roundId,
      hideAnswers: !revealed,
      answer: revealed ? round.word : null,
      overlay: {
        kind: 'save-the-candle',
        pattern: pattern(round.word, round.revealed),
        candle: round.candle,
        maxCandle: round.maxCandle,
        wrong: round.wrong.slice(),
        votes,
        won: round.won,
        relayPlatform: round.relayPlatform,
      },
      teaser: [],
    };
  }

  function reveal() {
    if (!round) return { success: false, error: 'No round' };
    round.status = 'revealed';
    clearVote();
    return { success: true, state: publish('reveal') };
  }

  function end() {
    clearVote();
    round = null;
    return { success: true, state: publish('end') };
  }

  function skip(opts) { end(); return start(opts); }

  function getTestHints() {
    if (!round) return null;
    const letters = [...new Set(round.word.split(''))];
    return { type: 'letters', letters, answers: [round.word, ...letters] };
  }

  return {
    id: 'save-the-candle', start, skip, reveal, end, handleGuess, setRelayPlatform, getTestHints, getState,
    on: emitter.on.bind(emitter), off: emitter.off.bind(emitter),
  };
}

module.exports = { createSaveTheCandleGame };
