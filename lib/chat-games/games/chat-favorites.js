
'use strict';

const { EventEmitter } = require('events');
const { normalizeAnswer } = require('../guess-stream');
const { censorProfanity, containsProfanity } = require('../profanity');

function clusterAnswers(entries) {
  const map = new Map();
  for (const e of entries) {
    const key = normalizeAnswer(e.normalized || e.text);
    if (!key) continue;
    if (!map.has(key)) map.set(key, { answer: key, display: e.text, count: 0, samples: [] });
    const row = map.get(key);
    row.count += 1;
    if (row.samples.length < 3) row.samples.push(e);
  }
  return [...map.values()].sort((a, b) => b.count - a.count || a.answer.localeCompare(b.answer));
}

function createChatFavoritesGame(deps = {}) {
  const emitter = new EventEmitter();
  let round = null;

  function publish(action) {
    const snap = getState();
    emitter.emit('update', { ...snap, action });
    return snap;
  }

  function start(opts = {}) {
    const bank = deps.getPrompts?.() || [];
    const prompt = opts.prompt || bank[Math.floor(Math.random() * Math.max(1, bank.length))] || 'Name something cozy';
    round = {
      status: 'collecting',
      roundId: (round?.roundId || 0) + 1,
      prompt,
      submissions: [],
      byUser: new Set(),
      board: [],
      veeGuesses: [],
      revealedSlots: [],
    };
    return { success: true, state: publish('start') };
  }

  function handleGuess(guess) {
    if (!round || round.status !== 'collecting') return { accepted: false, reason: 'inactive' };
    if (round.byUser.has(guess.userKey)) return { accepted: false, reason: 'cap' };
    const text = String(guess.original || guess.text || '').trim();
    if (!text || containsProfanity(text)) return { accepted: false, reason: 'profanity' };
    round.byUser.add(guess.userKey);
    round.submissions.push({
      userKey: guess.userKey, user: guess.user, displayName: guess.displayName,
      platform: guess.platform, text: censorProfanity(text), normalized: normalizeAnswer(text),
    });
    publish('submit');
    return { accepted: true };
  }

  function buildBoard() {
    if (!round) return [];
    const clustered = clusterAnswers(round.submissions).slice(0, 8);
    round.board = clustered.map((c, i) => ({
      rank: i + 1, answer: c.display, normalized: c.answer, count: c.count, revealed: false,
    }));
    round.status = 'vee-turn';
    return round.board;
  }

  function setVeeGuesses(guesses = []) {
    if (!round) return { success: false, error: 'No round' };
    if (!round.board.length) buildBoard();
    round.veeGuesses = guesses.map((g) => String(g));
    const hits = [];
    for (const g of round.veeGuesses) {
      const n = normalizeAnswer(g);
      const slot = round.board.find((b) => b.normalized === n || normalizeAnswer(b.answer) === n);
      if (slot && !slot.revealed) {
        slot.revealed = true;
        hits.push(slot);
      }
    }
    publish('vee-guess');
    return { success: true, hits, state: getState() };
  }

  function reveal() {
    if (!round) return { success: false, error: 'No round' };
    if (!round.board.length) buildBoard();
    for (const slot of round.board) {
      slot.revealed = true;
      for (const s of round.submissions) {
        if (s.normalized === slot.normalized) {
          deps.leaderboard?.recordPoints({
            platform: s.platform, user: s.user, displayName: s.displayName,
            points: Math.max(3, 12 - slot.rank), gameId: 'chat-favorites',
          });
        }
      }
    }
    round.status = 'revealed';
    return { success: true, state: publish('reveal') };
  }

  function getState() {
    if (!round) return { id: 'chat-favorites', label: 'Chat Favorites', status: 'idle', hideAnswers: true, overlay: { kind: 'chat-favorites' } };
    const hide = round.status !== 'revealed';
    return {
      id: 'chat-favorites', label: 'Chat Favorites', status: round.status, roundId: round.roundId,
      prompt: round.prompt, publicPrompt: round.prompt, hideAnswers: hide,
      overlay: {
        kind: 'chat-favorites',
        prompt: round.prompt,
        submissionCount: round.submissions.length,
        board: round.board.map((b) => ({
          rank: b.rank,
          count: b.count,
          answer: b.revealed || !hide ? b.answer : null,
          revealed: b.revealed,
        })),
        veeGuesses: round.veeGuesses,
      },
      teaser: round.submissions.length ? [`${round.submissions.length} answers in`] : [],
    };
  }

  function end() { round = null; return { success: true, state: publish('end') }; }
  function skip(opts) { end(); return start(opts); }

  function getTestHints() {
    return { type: 'answers', answers: ['blanket', 'cocoa', 'fireplace', 'pajamas', 'cookies'] };
  }

  return {
    id: 'chat-favorites', start, skip, reveal, end, handleGuess, buildBoard, setVeeGuesses, getTestHints, getState,
    on: emitter.on.bind(emitter), off: emitter.off.bind(emitter),
  };
}

module.exports = { createChatFavoritesGame, clusterAnswers };
