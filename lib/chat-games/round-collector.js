'use strict';

const { EventEmitter } = require('events');
const { normalizeAnswer } = require('./guess-stream');

const MIN_GRACE_MS = 15000;
const MAX_GRACE_MS = 90000;
/** YouTube publishedAt has one-second resolution and PC clocks drift a little. */
const SKEW_MS = 2000;

function graceFor(baseMs, youtubeDelayMs) {
  const base = Math.max(MIN_GRACE_MS, Number(baseMs) || MIN_GRACE_MS);
  const delay = Math.max(0, Number(youtubeDelayMs) || 0);
  return Math.min(MAX_GRACE_MS, Math.max(base, delay > 0 ? delay + 5000 : 0));
}

/** Platform send time when present, otherwise arrival time. */
function messageTime(guess, fallback) {
  const arrival = Number(guess.at) || fallback;
  const ts = Number(guess.platformTimestamp);
  if (!Number.isFinite(ts) || ts <= 0) return arrival;
  return Math.min(ts, arrival);
}

/**
 * Fixed-round collector for guess-stream 'guess' events.
 * Phases: idle -> warning -> open -> grace -> closed -> revealed.
 * A message belongs to the round when its platform time is inside [openAt, endAt]
 * and it arrives before the grace window ends. Each viewer scores at most once.
 */
function createRoundCollector(options = {}) {
  const emitter = new EventEmitter();
  const now = options.now || Date.now;
  const warningMs = () => Math.max(0, Number(options.getWarningMs?.() ?? options.warningMs ?? 10000));
  const roundMs = () => Math.min(120000, Math.max(60000, Number(options.getRoundMs?.() ?? options.roundMs ?? 90000)));
  const graceMs = () => graceFor(options.getGraceMs?.() ?? options.graceMs, options.getYoutubePollDelayMs?.());
  let round = null;
  let seq = 0;
  let timer = null;

  const stop = () => { if (timer) clearInterval(timer); timer = null; };

  function snapshot() {
    if (!round) {
      return { phase: 'idle', id: null, remainingMs: 0, elapsed: 0, entries: [], counts: { total: 0, correct: 0, byPlatform: {}, correctByPlatform: {} } };
    }
    const t = now();
    const end = { warning: round.openAt, open: round.endAt, grace: round.closeAt }[round.phase];
    const byPlatform = {};
    const correctByPlatform = {};
    let correct = 0;
    for (const v of round.viewers.values()) {
      byPlatform[v.platform] = (byPlatform[v.platform] || 0) + 1;
      if (v.correct) {
        correct += 1;
        correctByPlatform[v.platform] = (correctByPlatform[v.platform] || 0) + 1;
      }
    }
    return {
      phase: round.phase,
      id: round.id,
      warningMs: round.warningMs,
      roundMs: round.roundMs,
      graceMs: round.graceMs,
      remainingMs: end ? Math.max(0, end - t) : 0,
      elapsed: Math.min(1, Math.max(0, (t - round.openAt) / round.roundMs)),
      openedAt: round.openAt,
      endAt: round.endAt,
      acceptUntil: round.closeAt,
      entries: round.entries,
      counts: { total: round.viewers.size, correct, byPlatform, correctByPlatform },
    };
  }

  const emit = (action) => emitter.emit('update', { phase: round ? round.phase : 'idle', action });

  function setPhase(phase, action = phase) {
    round.phase = phase;
    if (phase === 'closed' || phase === 'revealed') stop();
    emit(action);
  }

  function advance() {
    if (!round) return;
    const t = now();
    if (round.phase === 'warning' && t >= round.openAt) setPhase('open');
    if (round && round.phase === 'open' && t >= round.endAt) {
      round.graceMs = graceMs();
      round.closeAt = round.endAt + round.graceMs;
      setPhase('grace');
    }
    if (round && round.phase === 'grace' && t >= round.closeAt) setPhase('closed');
    if (round && timer) emit('tick');
  }

  function start(opts = {}) {
    stop();
    const t = now();
    const w = warningMs();
    const r = roundMs();
    const g = graceMs();
    seq += 1;
    round = {
      id: seq,
      phase: w > 0 ? 'warning' : 'open',
      warningMs: w,
      roundMs: r,
      graceMs: g,
      openAt: t + w,
      endAt: t + w + r,
      closeAt: t + w + r + g,
      maxPerViewer: Math.max(1, Number(opts.maxPerViewer || options.maxPerViewer || 5)),
      entries: [],
      viewers: new Map(),
    };
    timer = setInterval(advance, 1000);
    if (timer.unref) timer.unref();
    emit('start');
    return snapshot();
  }

  /** Why a message can't join this round, or null when it can. */
  function check(guess) {
    advanceIfDue();
    if (!round || !['warning', 'open', 'grace'].includes(round.phase)) return 'inactive';
    if (round.phase === 'warning') return 'warning';
    const t = messageTime(guess, now());
    if (t < round.openAt - SKEW_MS) return 'stale';
    if (t > round.endAt + SKEW_MS) return 'late';
    return null;
  }

  function advanceIfDue() {
    if (!round) return;
    const due = { warning: round.openAt, open: round.endAt, grace: round.closeAt }[round.phase];
    if (due && now() >= due) advance();
  }

  function ingest(guess, { value, correct = false } = {}) {
    const reason = check(guess);
    if (reason) return { accepted: false, reason };
    const key = guess.userKey;
    const viewer = round.viewers.get(key) || { platform: guess.platform, used: 0, correct: null };
    if (viewer.correct) return { accepted: false, reason: 'already-correct' };
    if (viewer.used >= round.maxPerViewer) return { accepted: false, reason: 'cap' };
    const original = guess.original != null ? guess.original : guess.text;
    const entry = {
      userKey: key,
      user: guess.user,
      displayName: guess.displayName || guess.user,
      platform: guess.platform,
      text: guess.text,
      original,
      normalized: guess.normalized || normalizeAnswer(original),
      value: value === undefined ? null : value,
      correct: Boolean(correct),
      at: guess.at || now(),
      platformTimestamp: messageTime(guess, now()),
      simulated: Boolean(guess.simulated),
    };
    viewer.used += 1;
    if (entry.correct) viewer.correct = entry;
    round.viewers.set(key, viewer);
    round.entries.push(entry);
    return { accepted: true, entry, correct: entry.correct };
  }

  /** End the answer window early; messages sent before now still count during grace. */
  function closeEarly() {
    if (!round || !['warning', 'open'].includes(round.phase)) return;
    const t = now();
    round.openAt = Math.min(round.openAt, t);
    round.endAt = t;
    round.graceMs = graceMs();
    round.closeAt = t + round.graceMs;
    setPhase('grace');
  }

  function markCorrect(predicate) {
    if (!round) return;
    for (const e of round.entries) {
      e.correct = Boolean(predicate(e));
      const v = round.viewers.get(e.userKey);
      if (e.correct && !v.correct) v.correct = e;
    }
  }

  const getCorrectEntries = () => (round ? [...round.viewers.values()].map((v) => v.correct).filter(Boolean) : []);

  function reveal() {
    if (round && round.phase !== 'revealed') {
      round.phase = 'revealed';
      stop();
    }
  }

  function end() {
    stop();
    round = null;
  }

  return { start, ingest, check, advance, closeEarly, markCorrect, reveal, end, getState: snapshot, getCorrectEntries, on: emitter.on.bind(emitter) };
}

module.exports = { createRoundCollector, graceFor, messageTime, MIN_GRACE_MS };
