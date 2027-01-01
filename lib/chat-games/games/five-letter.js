
'use strict';

const { EventEmitter } = require('events');
const { normalizeAnswer } = require('../guess-stream');

function scoreGuess(secret, guess) {
  const s = secret.split('');
  const g = guess.split('');
  const res = Array(5).fill('absent');
  const left = {};
  for (let i = 0; i < 5; i += 1) {
    if (g[i] === s[i]) { res[i] = 'correct'; s[i] = null; }
    else left[s[i]] = (left[s[i]] || 0) + 1;
  }
  for (let i = 0; i < 5; i += 1) {
    if (res[i] === 'correct') continue;
    if (left[g[i]]) { res[i] = 'present'; left[g[i]] -= 1; }
  }
  return res;
}

function createFiveLetterGame(deps = {}) {
  const emitter = new EventEmitter();
  let round = null;

  function publish(action) {
    const snap = getState();
    emitter.emit('update', { ...snap, action });
    return snap;
  }

  function pick(opts = {}) {
    if (opts.word) return String(opts.word).toLowerCase();
    const answers = deps.getAnswers?.() || ['apple', 'crane', 'flame', 'bread', 'plant'];
    return answers[Math.floor(Math.random() * answers.length)];
  }

  function start(opts = {}) {
    const word = pick(opts);
    round = {
      status: 'active',
      roundId: (round?.roundId || 0) + 1,
      word,
      rows: [],
      guessed: new Set(),
      useful: new Map(),
      solved: false,
    };
    return { success: true, state: publish('start') };
  }

  function handleGuess(guess) {
    if (!round || round.status !== 'active') return { accepted: false, reason: 'inactive' };
    const w = normalizeAnswer(guess.normalized || guess.text).replace(/\s+/g, '');
    if (!/^[a-z]{5}$/.test(w)) return { accepted: false, reason: 'not-five' };
    const guesses = deps.getGuesses?.() || [];
    const answers = deps.getAnswers?.() || [];
    if (w !== round.word && !guesses.includes(w) && !answers.includes(w)) {
      return { accepted: false, reason: 'not-dictionary' };
    }
    if (round.guessed.has(w)) return { accepted: false, reason: 'duplicate' };
    round.guessed.add(w);
    const tiles = scoreGuess(round.word, w);
    round.rows.push({
      word: w,
      tiles,
      by: { user: guess.user, displayName: guess.displayName, platform: guess.platform },
    });
    // Partial credit for useful letters
    let pts = 0;
    tiles.forEach((t, i) => {
      if (t === 'correct') pts += 3;
      else if (t === 'present') pts += 1;
    });
    if (pts) {
      deps.leaderboard?.recordPoints({
        platform: guess.platform, user: guess.user, displayName: guess.displayName,
        points: pts, gameId: 'five-letter',
      });
    }
    if (w === round.word) {
      round.solved = true;
      round.status = 'revealed';
      deps.leaderboard?.recordPoints({
        platform: guess.platform, user: guess.user, displayName: guess.displayName,
        points: 15, gameId: 'five-letter',
      });
    } else if (round.rows.length >= 12) {
      round.status = 'revealed';
    }
    publish('guess');
    return { accepted: true, tiles, solved: round.solved };
  }

  function getState() {
    if (!round) return { id: 'five-letter', label: 'Shared Five-Letter Board', status: 'idle', hideAnswers: true, overlay: { kind: 'five-letter', rows: [] } };
    const revealed = round.status === 'revealed';
    return {
      id: 'five-letter', label: 'Shared Five-Letter Board', status: round.status, roundId: round.roundId,
      hideAnswers: !revealed, answer: revealed ? round.word : null,
      overlay: { kind: 'five-letter', rows: round.rows.slice(-8), solved: round.solved },
      teaser: [],
    };
  }

  function reveal() { if (round) round.status = 'revealed'; return { success: true, state: publish('reveal') }; }
  function end() { round = null; return { success: true, state: publish('end') }; }
  function skip(opts) { end(); return start(opts); }

  function getTestHints() {
    if (!round) return null;
    const near = (deps.getGuesses?.() || []).filter((w) => w !== round.word).slice(0, 8);
    return { type: 'answers', answers: [round.word, ...near] };
  }

  return { id: 'five-letter', start, skip, reveal, end, handleGuess, getTestHints, getState, on: emitter.on.bind(emitter), off: emitter.off.bind(emitter) };
}

module.exports = { createFiveLetterGame, scoreGuess };
