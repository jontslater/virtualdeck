'use strict';

const { EventEmitter } = require('events');
const { normalizeAnswer } = require('./guess-stream');

/**
 * Fair fixed-round collector for multi-platform chat (YouTube polling lag aware).
 *
 * Phases: idle → warning → open → grace → closed → revealed
 * - warning: ~10s countdown before answers count
 * - open: fixed round window (60–120s typical)
 * - grace: closing window ≥15s (or longer if YouTube poll delay is higher)
 * - All correct answers earn equal points (no first-answer bonus)
 * - Uses platformTimestamp when present; drops stale messages from before the round
 */
function createRoundCollector(options = {}) {
  const emitter = new EventEmitter();
  const now = options.now || Date.now;
  const getWarningMs = () => Math.max(0, Number(options.getWarningMs?.() ?? options.warningMs ?? 10000));
  const getRoundMs = () => {
    const n = Number(options.getRoundMs?.() ?? options.roundMs ?? 90000);
    return Math.min(120000, Math.max(60000, n));
  };
  const getGraceMs = () => {
    const base = Math.max(15000, Number(options.getGraceMs?.() ?? options.graceMs ?? 15000));
    const ytDelay = Math.max(0, Number(options.getYoutubePollDelayMs?.() ?? 0));
    return Math.max(base, ytDelay + 5000);
  };
  const maxPerViewer = () => Math.max(1, Number(options.getMaxPerViewer?.() ?? options.maxPerViewer ?? 3));

  let round = null;
  let timer = null;

  function clearTimer() {
    if (timer) clearInterval(timer);
    timer = null;
  }

  function snapshot() {
    if (!round) {
      return {
        phase: 'idle',
        id: null,
        warningMs: getWarningMs(),
        roundMs: getRoundMs(),
        graceMs: getGraceMs(),
        remainingMs: 0,
        acceptUntil: null,
        openedAt: null,
        closedAt: null,
        entries: [],
        correctKeys: [],
        counts: { total: 0, correct: 0, byPlatform: {} },
      };
    }
    const t = now();
    let remainingMs = 0;
    if (round.phase === 'warning') remainingMs = Math.max(0, round.openAt - t);
    else if (round.phase === 'open') remainingMs = Math.max(0, round.graceAt - t);
    else if (round.phase === 'grace') remainingMs = Math.max(0, round.closeAt - t);
    const byPlatform = {};
    for (const e of round.entries) {
      byPlatform[e.platform] = (byPlatform[e.platform] || 0) + 1;
    }
    return {
      phase: round.phase,
      id: round.id,
      warningMs: round.warningMs,
      roundMs: round.roundMs,
      graceMs: round.graceMs,
      remainingMs,
      acceptUntil: round.closeAt,
      openedAt: round.openAt,
      closedAt: round.phase === 'closed' || round.phase === 'revealed' ? round.closeAt : null,
      entries: round.entries.slice(),
      correctKeys: [...round.correctKeys],
      counts: {
        total: round.entries.length,
        correct: round.correctKeys.size,
        byPlatform,
      },
    };
  }

  function emitUpdate(extra = {}) {
    const snap = snapshot();
    emitter.emit('update', { ...snap, ...extra });
    return snap;
  }

  function advance() {
    if (!round) return;
    const t = now();
    if (round.phase === 'warning' && t >= round.openAt) {
      round.phase = 'open';
      emitUpdate({ action: 'open' });
    }
    if (round.phase === 'open' && t >= round.graceAt) {
      round.phase = 'grace';
      emitUpdate({ action: 'grace' });
    }
    if ((round.phase === 'open' || round.phase === 'grace') && t >= round.closeAt) {
      round.phase = 'closed';
      clearTimer();
      emitUpdate({ action: 'closed' });
    }
    if (round.phase === 'warning' || round.phase === 'open' || round.phase === 'grace') {
      emitUpdate({ action: 'tick' });
    }
  }

  function start(opts = {}) {
    clearTimer();
    const warningMs = opts.warningMs != null ? Number(opts.warningMs) : getWarningMs();
    const roundMs = opts.roundMs != null ? Number(opts.roundMs) : getRoundMs();
    const graceMs = opts.graceMs != null ? Number(opts.graceMs) : getGraceMs();
    const t = now();
    round = {
      id: (round && round.id ? round.id : 0) + 1,
      phase: warningMs > 0 ? 'warning' : 'open',
      warningMs,
      roundMs,
      graceMs,
      createdAt: t,
      openAt: t + warningMs,
      graceAt: t + warningMs + roundMs,
      closeAt: t + warningMs + roundMs + graceMs,
      entries: [],
      perViewer: new Map(),
      correctKeys: new Set(),
      isCorrect: typeof opts.isCorrect === 'function' ? opts.isCorrect : null,
      acceptPredicate: typeof opts.accept === 'function' ? opts.accept : () => true,
    };
    if (opts.id != null) round.id = Number(opts.id) || round.id;
    timer = setInterval(advance, 250);
    if (typeof timer.unref === 'function') timer.unref();
    emitUpdate({ action: 'start' });
    return snapshot();
  }

  function reveal() {
    if (!round) return snapshot();
    if (round.phase !== 'revealed') {
      round.phase = 'revealed';
      clearTimer();
      emitUpdate({ action: 'reveal' });
    }
    return snapshot();
  }

  function end() {
    clearTimer();
    round = null;
    emitUpdate({ action: 'end' });
    return snapshot();
  }

  function messageTime(guess) {
    const ts = Number(guess.platformTimestamp || guess.timestamp || guess.at);
    return Number.isFinite(ts) && ts > 0 ? ts : Number(guess.at) || now();
  }

  /**
   * Ingest a guess-stream event. Returns acceptance metadata.
   * `markCorrect` can force correct; otherwise uses round.isCorrect(guess).
   */
  function ingest(guess, { markCorrect } = {}) {
    if (!round || (round.phase !== 'open' && round.phase !== 'grace' && round.phase !== 'warning')) {
      return { accepted: false, reason: 'inactive' };
    }
    const tMsg = messageTime(guess);
    // Drop messages that left the platform before this round started accepting.
    if (tMsg < round.openAt - 2000) return { accepted: false, reason: 'stale' };
    if (round.phase === 'warning') return { accepted: false, reason: 'warning' };
    if (tMsg > round.closeAt + 1000) return { accepted: false, reason: 'late' };

    if (!round.acceptPredicate(guess)) return { accepted: false, reason: 'rejected' };

    const key = guess.userKey;
    const used = round.perViewer.get(key) || 0;
    if (used >= maxPerViewer()) return { accepted: false, reason: 'cap' };

    const entry = {
      userKey: key,
      user: guess.user,
      displayName: guess.displayName || guess.user,
      platform: guess.platform,
      text: guess.text,
      normalized: guess.normalized || normalizeAnswer(guess.text),
      original: guess.original != null ? guess.original : guess.text,
      at: guess.at || now(),
      platformTimestamp: tMsg,
      simulated: Boolean(guess.simulated),
    };

    let correct = false;
    if (markCorrect === true) correct = true;
    else if (markCorrect === false) correct = false;
    else if (round.isCorrect) correct = Boolean(round.isCorrect(entry));

    entry.correct = correct;
    round.perViewer.set(key, used + 1);
    round.entries.push(entry);
    if (correct) round.correctKeys.add(key);
    emitUpdate({ action: 'entry', entry });
    return { accepted: true, entry, correct };
  }

  function getCorrectEntries() {
    if (!round) return [];
    return round.entries.filter((e) => e.correct);
  }

  function setCorrectness(predicate) {
    if (round) round.isCorrect = predicate;
  }

  return {
    start,
    reveal,
    end,
    ingest,
    advance,
    getState: snapshot,
    getCorrectEntries,
    setCorrectness,
    on: emitter.on.bind(emitter),
    off: emitter.off.bind(emitter),
  };
}

module.exports = { createRoundCollector };
