'use strict';

const { EventEmitter } = require('events');
const { createRoundCollector } = require('../round-collector');
const { normalizeAnswer, platformLabel } = require('../guess-stream');

function shuffle(arr, rng = Math.random) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function scrambleWord(word, rng = Math.random) {
  const letters = String(word).toUpperCase().split('');
  if (letters.length < 2) return letters.join('');
  let out = letters;
  for (let attempt = 0; attempt < 12; attempt += 1) {
    out = shuffle(letters, rng);
    if (out.join('') !== letters.join('')) break;
  }
  return out.join('');
}

function equalPointsAward(entries, pointsPerCorrect, gameId, leaderboard) {
  const awarded = [];
  for (const e of entries) {
    if (!e.correct) continue;
    leaderboard?.recordPoints({
      platform: e.platform,
      user: e.user,
      displayName: e.displayName,
      points: pointsPerCorrect,
      gameId,
    });
    awarded.push({ ...e, points: pointsPerCorrect });
  }
  return awarded;
}

/**
 * Shared helpers + default overlay-safe state shaping.
 */
function createGameShell(meta, deps = {}) {
  const emitter = new EventEmitter();
  const now = deps.now || Date.now;
  const collector = createRoundCollector({
    now,
    getWarningMs: () => deps.getWarningMs?.() ?? 10000,
    getRoundMs: () => deps.getRoundMs?.() ?? 90000,
    getGraceMs: () => deps.getGraceMs?.() ?? 15000,
    getYoutubePollDelayMs: () => deps.getYoutubePollDelayMs?.() ?? 8000,
    getMaxPerViewer: () => deps.getMaxPerViewer?.() ?? 3,
  });

  let state = {
    id: meta.id,
    label: meta.label,
    status: 'idle',
    roundId: 0,
    prompt: null,
    publicPrompt: null,
    answer: null,
    answers: [],
    hint: null,
    overlay: {},
    collector: collector.getState(),
    results: null,
    error: null,
  };

  function publish(extra = {}) {
    state = { ...state, collector: collector.getState(), ...extra };
    const safe = getPublicState();
    emitter.emit('update', safe);
    return safe;
  }

  function getPublicState() {
    const revealed = state.status === 'revealed' || state.status === 'idle';
    const c = state.collector || collector.getState();
    return {
      id: state.id,
      label: state.label,
      status: state.status,
      roundId: state.roundId,
      phase: c.phase,
      remainingMs: c.remainingMs,
      warningMs: c.warningMs,
      roundMs: c.roundMs,
      graceMs: c.graceMs,
      prompt: state.publicPrompt || state.prompt,
      hint: state.hint,
      overlay: state.overlay || {},
      // Hide exact answers until reveal; show counts / platform teasers instead.
      answer: revealed ? state.answer : null,
      answers: revealed ? state.answers : [],
      correctCount: c.counts?.correct || 0,
      totalGuesses: c.counts?.total || 0,
      byPlatform: c.counts?.byPlatform || {},
      teaser:
        !revealed && c.counts?.correct
          ? Object.entries(c.counts.byPlatform || {})
              .filter(([, n]) => n > 0)
              .map(([p]) => `Someone from ${platformLabel(p)} got it!`)
              .slice(0, 3)
          : [],
      results: revealed ? state.results : null,
      hideAnswers: !revealed,
      error: state.error,
    };
  }

  collector.on('update', () => {
    if (state.status === 'active' || state.status === 'warning') {
      const c = collector.getState();
      if (c.phase === 'warning') state.status = 'warning';
      else if (c.phase === 'open' || c.phase === 'grace') state.status = 'active';
      else if (c.phase === 'closed') {
        // Auto-reveal when the fair window closes unless the game opts out.
        if (deps.autoRevealOnClose !== false && state.status !== 'revealed') {
          revealInternal();
          return;
        }
        state.status = 'closed';
      }
      publish({ action: 'tick' });
    }
  });

  function revealInternal() {
    const correct = collector.getCorrectEntries();
    const pointsRaw = typeof deps.pointsPerCorrect === 'function' ? deps.pointsPerCorrect() : deps.pointsPerCorrect;
    const points = Number(pointsRaw ?? 10);
    const awarded = equalPointsAward(correct, points, meta.id, deps.leaderboard);
    collector.reveal();
    state.status = 'revealed';
    state.results = {
      correctCount: correct.length,
      awarded,
      answer: state.answer,
      answers: state.answers,
    };
    publish({ action: 'reveal' });
  }

  return {
    meta,
    emitter,
    collector,
    now,
    get state() {
      return state;
    },
    setState(patch) {
      state = { ...state, ...patch };
    },
    publish,
    getPublicState,
    revealInternal,
    normalizeAnswer,
    shuffle,
    scrambleWord,
    platformLabel,
    on: emitter.on.bind(emitter),
    off: emitter.off.bind(emitter),
  };
}

module.exports = {
  createGameShell,
  shuffle,
  scrambleWord,
  equalPointsAward,
};
