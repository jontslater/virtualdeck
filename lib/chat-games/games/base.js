'use strict';

const { EventEmitter } = require('events');
const { createRoundCollector } = require('../round-collector');
const { normalizeAnswer, platformLabel } = require('../guess-stream');
const { CHAT_GAMES } = require('../game-catalog');

function shuffle(arr, rng = Math.random) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];

/** Draws every item once before repeating. */
function createDeck(getItems) {
  let deck = [];
  return () => {
    if (!deck.length) deck = shuffle(getItems() || []);
    return deck.pop();
  };
}

function scrambleWord(word, rng = Math.random) {
  const letters = String(word).toUpperCase().split('');
  let out = letters;
  for (let i = 0; i < 20; i += 1) {
    out = shuffle(letters, rng);
    if (out.join('') !== letters.join('')) break;
  }
  return out.join('');
}

/** Loose comparison key: no punctuation, articles, or spaces. */
function matchKey(text) {
  return normalizeAnswer(String(text || '').replace(/[-_/]/g, ' ').replace(/&/g, ' and '))
    .replace(/^(the|a|an) /, '')
    .replace(/\s+/g, '');
}

const rawKey = (text) => String(text || '').replace(/[\ufe0f\u200d\s]/g, '').toLowerCase();

/** Match typed text against options: 1..n, the option text, or an emoji option. */
function optionIndex(options, guess) {
  const raw = String(guess.original != null ? guess.original : guess.text || '').trim();
  const norm = normalizeAnswer(raw);
  const exact = options.findIndex((o) => rawKey(o) && rawKey(o) === rawKey(raw));
  if (exact >= 0) return exact;
  if (/^\d$/.test(norm)) {
    const i = Number(norm) - 1;
    return i >= 0 && i < options.length ? i : -1;
  }
  const key = matchKey(raw);
  return key ? options.findIndex((o) => matchKey(o) === key) : -1;
}

const player = (g) => ({ userKey: g.userKey, user: g.user, displayName: g.displayName || g.user, platform: g.platform, simulated: Boolean(g.simulated) });

function tally(entries, n) {
  const totals = Array(n).fill(0);
  const byPlatform = {};
  for (const e of entries) {
    totals[e.value] += 1;
    byPlatform[e.platform] = byPlatform[e.platform] || Array(n).fill(0);
    byPlatform[e.platform][e.value] += 1;
  }
  return { totals, byPlatform };
}

/**
 * Lifecycle shared by every game. `def` supplies:
 *  setup(opts) -> round data (or {error}), guess(r, g), view(r, done), score(r) -> [{...player, points}],
 *  hints(r), mask(r, text), onClose(r) -> 'hold' to wait for the host, tick(r), actions, panel(r).
 * def.timed === false runs without the fixed collector window.
 */
function createGame(id, def, deps = {}) {
  const label = (CHAT_GAMES.find((g) => g.id === id) || {}).label || id;
  const emitter = new EventEmitter();
  const now = deps.now || Date.now;
  const points = () => Number(deps.getPoints?.() ?? 10);
  const collector = createRoundCollector({ ...deps, now });
  let r = null;
  let roundId = 0;
  let timer = null;
  let lastOpts = {};

  const ctx = { now, points, collector, deps, finish: () => finish(), publish: (a) => publish(a) };

  function stopTimer() { if (timer) clearInterval(timer); timer = null; }

  function getState() {
    if (!r) return { id, label, status: 'idle', roundId, overlay: { kind: id } };
    const c = collector.getState();
    const done = r.status === 'revealed';
    const view = def.view(r, done, ctx) || {};
    const correctBy = r.showCorrect === false ? {} : c.counts.correctByPlatform;
    const remainingMs = r.remainingMs ? r.remainingMs() : c.remainingMs;
    return {
      id, label, roundId,
      status: r.status,
      phase: r.status === 'active' && c.phase === 'grace' ? 'grace' : r.status,
      remainingMs: done ? 0 : remainingMs,
      participants: r.participants ? r.participants.size : c.counts.total,
      correctCount: r.showCorrect === false ? null : c.counts.correct,
      teaser: done ? [] : Object.keys(correctBy).map((p) => `Someone from ${platformLabel(p)} got it!`),
      answer: done ? r.answer || null : null,
      overlay: { kind: id, ...view },
      results: done ? r.results : null,
    };
  }

  function publish(action) {
    const s = getState();
    emitter.emit('update', { ...s, action });
    return s;
  }

  function finish() {
    if (!r || r.status === 'revealed') return;
    stopTimer();
    collector.reveal();
    const c = collector.getState();
    const awarded = (def.score ? def.score(r, ctx) : collector.getCorrectEntries().map((e) => ({ ...player(e), points: points() })))
      .filter((a) => a.points > 0);
    for (const a of awarded) deps.award?.({ ...a, gameId: id });
    const byPlatform = {};
    const correctByPlatform = {};
    if (r.participants) {
      for (const p of r.participants.values()) byPlatform[p.platform] = (byPlatform[p.platform] || 0) + 1;
      for (const a of awarded) correctByPlatform[a.platform] = (correctByPlatform[a.platform] || 0) + 1;
    }
    r.results = {
      awarded: awarded.map(({ userKey, displayName, platform, points: pts }) => ({ userKey, displayName, platform, points: pts })),
      count: awarded.length,
      points: awarded.length ? awarded[0].points : points(),
      byPlatform: r.participants ? byPlatform : c.counts.byPlatform,
      correctByPlatform: r.participants ? correctByPlatform : c.counts.correctByPlatform,
      ...(def.outcome ? def.outcome(r, ctx) : {}),
    };
    r.status = 'revealed';
    publish('reveal');
  }

  collector.on('update', ({ action }) => {
    if (!r) return;
    if (action === 'open') { r.status = 'active'; publish('open'); }
    else if (action === 'grace') publish('grace');
    else if (action === 'closed') {
      if (def.onClose && def.onClose(r, ctx) === 'hold') { r.status = 'hold'; publish('hold'); }
      else finish();
    } else if (action === 'tick') {
      if (def.tick) def.tick(r, ctx);
      publish('tick');
    }
  });

  function start(opts = {}) {
    const data = def.setup(opts, ctx);
    if (data.error) return { success: false, error: data.error };
    stopTimer();
    collector.end();
    lastOpts = def.keep ? def.keep(opts) : {};
    roundId += 1;
    r = { status: 'active', startedAt: now(), ...data };
    if (def.timed === false) {
      r.participants = new Map();
      if (def.tick) {
        timer = setInterval(() => tick(), 1000);
        if (timer.unref) timer.unref();
      }
    } else {
      const c = collector.start({ maxPerViewer: r.maxPerViewer || def.maxPerViewer || 5 });
      r.status = c.phase === 'warning' ? 'warning' : 'active';
    }
    return { success: true, state: publish('start') };
  }

  function tick() {
    if (!r || r.status !== 'active') return;
    if (def.timed === false) {
      def.tick?.(r, ctx);
      if (r && r.status === 'active') publish('tick');
    } else collector.advance();
  }

  function handleGuess(g) {
    if (!r || r.status !== 'active' && r.status !== 'warning') return { accepted: false, reason: 'inactive' };
    if (def.timed !== false) {
      const reason = collector.check(g);
      if (reason) return { accepted: false, reason };
    }
    if (def.timed === false && Number(g.platformTimestamp) > 0 && Number(g.platformTimestamp) < r.startedAt - 2000) return { accepted: false, reason: 'stale' };
    if (g.isVote && !def.votes) return { accepted: false, reason: 'not-plain-message' };
    const res = def.guess(r, g, ctx) || { accepted: false };
    if (res.accepted && r.status !== 'revealed') publish('guess');
    return res;
  }

  function reveal() {
    if (!r) return { success: false, error: 'Start a round first.' };
    if (r.status !== 'revealed' && def.onReveal) {
      const res = def.onReveal(r, ctx);
      if (res) { publish('hold'); return res; }
    }
    finish();
    return { success: true, state: getState() };
  }

  function end() {
    stopTimer();
    collector.end();
    r = null;
    return { success: true, state: publish('end') };
  }

  function act(name, payload) {
    const fn = def.actions && def.actions[name];
    if (!fn) return { success: false, error: `Unknown game action: ${name}` };
    if (!r) return { success: false, error: 'Start a round first.' };
    const res = fn(r, payload || {}, ctx) || { success: true };
    publish(name);
    return { ...res, state: getState() };
  }

  const live = () => r && r.status !== 'revealed';

  return {
    id, start, reveal, end, handleGuess, act, tick, getState,
    skip: (opts) => start({ ...lastOpts, ...(opts || {}) }),
    shouldMask: (text) => Boolean(live() && def.mask && def.mask(r, String(text || ''))),
    getPanel: () => (r && def.panel ? def.panel(r, ctx) : null),
    getTestHints: () => (r && r.status === 'active' && def.hints ? def.hints(r, ctx) : null),
    progress: () => (r && def.progress ? def.progress(r) : null),
    on: emitter.on.bind(emitter),
  };
}

/** Standard "everyone who gets it right scores" game. */
function quizDef(setup, view, extra = {}) {
  return {
    setup: (opts, ctx) => {
      const d = setup(opts, ctx);
      if (d.error) return d;
      d.keys = new Set([d.answer, ...(d.answers || [])].map(matchKey).filter(Boolean));
      return d;
    },
    guess: (r, g, ctx) => {
      const key = matchKey(g.text);
      if (!key) return { accepted: false, reason: 'empty' };
      return ctx.collector.ingest(g, { correct: r.keys.has(key) });
    },
    mask: (r, text) => {
      if (r.keys.has(matchKey(text))) return true;
      // Also catch the answer inside a longer message, e.g. "is it blanket?".
      const words = ` ${normalizeAnswer(text)} `;
      return [r.answer, ...(r.answers || [])].some((a) => { const n = normalizeAnswer(a); return n.length > 2 && words.includes(` ${n} `); });
    },
    hints: (r) => ({ right: [r.answer], wrong: ['blanket', 'pancake', 'lantern', 'meadow', 'teapot'].filter((w) => !r.keys.has(w)) }),
    view,
    ...extra,
  };
}

module.exports = { createGame, quizDef, createDeck, shuffle, pick, scrambleWord, matchKey, optionIndex, player, tally };
