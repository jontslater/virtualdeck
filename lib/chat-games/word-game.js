'use strict';

const { EventEmitter } = require('events');
const { extractBareWordGuess, makeUserKey } = require('./message');
const { formatWinner } = require('./guess-stream');
const { isVocabWord, pickSecretWord, getVocabulary } = require('./vocabulary');
const { prepareRoundRanks, rankGuessRemote } = require('./embeddings-client');
const { rankOutOfVocab } = require('./local-ranker');

const DEFAULT_ROUND_DURATION_SEC = 180;
const MIN_ROUND_DURATION_SEC = 30;
const MAX_ROUND_DURATION_SEC = 900;

/**
 * Contexto-style word game (own build — no Contexto API).
 * Guesses are bare single words in chat (no !guess prefix).
 */
function createWordGameEngine(deps = {}) {
  const emitter = new EventEmitter();
  let roundId = 0;
  /** @type {null | {
   *   id: number,
   *   secret: string,
   *   status: 'preparing'|'active'|'revealed'|'idle',
   *   ranks: Record<string, number>,
   *   method: string,
   *   rankSource: string,
   *   guesses: Array<object>,
   *   guessedWords: Set<string>,
   *   lastGuessAt: Map<string, number>,
   *   winner: null | object,
   *   startedAt: number,
   *   durationSec: number,
   *   endsAt: number | null,
   *   timedOut: boolean,
   *   error: string | null,
   * }} */
  let round = null;
  let timerHandle = null;
  const recentSecrets = [];

  function rateLimitMs() {
    return Math.max(500, Number(deps.getRateLimitMs?.() || 4000));
  }

  function topN() {
    return Math.min(30, Math.max(3, Number(deps.getTopN?.() || 12)));
  }

  function clampDuration(sec) {
    const n = Math.round(Number(sec));
    if (!Number.isFinite(n)) return DEFAULT_ROUND_DURATION_SEC;
    return Math.min(MAX_ROUND_DURATION_SEC, Math.max(MIN_ROUND_DURATION_SEC, n));
  }

  function roundDurationSec(override) {
    if (override != null) return clampDuration(override);
    return clampDuration(deps.getRoundDurationSec?.() || DEFAULT_ROUND_DURATION_SEC);
  }

  function clearTimer() {
    if (timerHandle) {
      clearInterval(timerHandle);
      timerHandle = null;
    }
  }

  function remainingSecNow() {
    if (!round || !round.endsAt || round.status !== 'active') {
      if (round && round.status === 'revealed' && round.winner) return Math.max(0, round._remainingAtWin || 0);
      if (round && round.timedOut) return 0;
      return round && round.durationSec != null ? round.durationSec : roundDurationSec();
    }
    return Math.max(0, Math.ceil((round.endsAt - Date.now()) / 1000));
  }

  function snapshot() {
    if (!round) {
      return {
        status: 'idle',
        id: null,
        secretRevealed: null,
        topGuesses: [],
        guessCount: 0,
        winner: null,
        method: null,
        rankSource: null,
        error: null,
        preparing: false,
        durationSec: roundDurationSec(),
        remainingSec: roundDurationSec(),
        endsAt: null,
        timedOut: false,
        timerRunning: false,
      };
    }
    const reveal = round.status === 'revealed';
    const sorted = [...round.guesses].sort((a, b) => a.rank - b.rank || a.at - b.at);
    const remainingSec = remainingSecNow();
    return {
      status: round.status,
      id: round.id,
      secretRevealed: reveal ? round.secret : null,
      topGuesses: sorted.slice(0, topN()),
      guessCount: round.guesses.length,
      winner: round.winner,
      method: round.method,
      rankSource: round.rankSource,
      error: round.error,
      preparing: round.status === 'preparing',
      startedAt: round.startedAt,
      durationSec: round.durationSec,
      remainingSec,
      endsAt: round.endsAt,
      timedOut: Boolean(round.timedOut),
      timerRunning: round.status === 'active' && Boolean(round.endsAt),
    };
  }

  function emitUpdate(extra = {}) {
    const snap = snapshot();
    emitter.emit('update', { ...snap, ...extra });
    return snap;
  }

  function onTimerExpired() {
    if (!round || round.status !== 'active') return;
    clearTimer();
    round.timedOut = true;
    round.endsAt = Date.now();
    round.status = 'revealed';
    emitUpdate({ action: 'timeout' });
  }

  function startTimer() {
    clearTimer();
    if (!round || round.status !== 'active' || !round.endsAt) return;
    let lastEmittedSec = remainingSecNow();
    timerHandle = setInterval(() => {
      if (!round || round.status !== 'active') {
        clearTimer();
        return;
      }
      const remaining = remainingSecNow();
      if (remaining <= 0) {
        onTimerExpired();
        return;
      }
      if (remaining !== lastEmittedSec) {
        lastEmittedSec = remaining;
        emitUpdate({ action: 'tick' });
      }
    }, 250);
  }

  async function startRound(opts = {}) {
    clearTimer();
    const secret =
      (opts.secretWord && String(opts.secretWord).toLowerCase().trim()) ||
      pickSecretWord(recentSecrets);
    const durationSec = roundDurationSec(opts.durationSec);
    roundId += 1;
    const id = roundId;
    round = {
      id,
      secret,
      status: 'preparing',
      ranks: {},
      method: 'pending',
      rankSource: 'pending',
      guesses: [],
      guessedWords: new Set(),
      lastGuessAt: new Map(),
      winner: null,
      startedAt: Date.now(),
      durationSec,
      endsAt: null,
      timedOut: false,
      _remainingAtWin: null,
      error: null,
    };
    emitUpdate({ action: 'preparing' });

    const apiBaseUrl = deps.getApiBaseUrl?.() || 'https://virtualdeck.app';
    const prepared = await (deps.prepareRoundRanks || prepareRoundRanks)({
      apiBaseUrl,
      secretWord: secret,
      allowLocalFallback: opts.allowLocalFallback !== false,
      fetchImpl: deps.fetchImpl,
    });

    if (!round || round.id !== id) {
      return { success: false, error: 'Round superseded' };
    }

    if (!prepared.ok) {
      round.status = 'idle';
      round.error = prepared.error || 'Could not prepare rankings';
      emitUpdate({ action: 'error' });
      return { success: false, error: round.error };
    }

    round.ranks = prepared.ranks;
    round.method = prepared.method;
    round.rankSource = prepared.source;
    round.status = 'active';
    round.endsAt = Date.now() + durationSec * 1000;
    recentSecrets.push(secret);
    if (recentSecrets.length > 12) recentSecrets.shift();

    // Feed test-mode hint words near the secret (low ranks) when available.
    if (typeof deps.onRoundReady === 'function') {
      try {
        const near = Object.entries(round.ranks)
          .filter(([, rank]) => rank > 1 && rank <= 40)
          .sort((a, b) => a[1] - b[1])
          .slice(0, 20)
          .map(([w]) => w);
        deps.onRoundReady({ secret, nearWords: near, ranks: round.ranks });
      } catch {
        // ignore
      }
    }

    startTimer();
    emitUpdate({ action: 'start' });
    return { success: true, state: snapshot() };
  }

  async function skipRound() {
    clearTimer();
    if (round && (round.status === 'active' || round.status === 'preparing')) {
      round.status = 'idle';
      emitUpdate({ action: 'skip' });
    }
    return startRound({ allowLocalFallback: true });
  }

  function revealRound() {
    if (!round || round.status === 'idle') {
      return { success: false, error: 'No active round' };
    }
    clearTimer();
    if (round.status === 'active') {
      round._remainingAtWin = remainingSecNow();
    }
    round.status = 'revealed';
    emitUpdate({ action: 'reveal' });
    return { success: true, state: snapshot() };
  }

  function endRound() {
    clearTimer();
    if (round) {
      round.status = 'idle';
      emitUpdate({ action: 'end' });
    }
    round = null;
    return { success: true, state: snapshot() };
  }

  async function handleChatMessage(msg) {
    if (!round || round.status !== 'active') {
      return { accepted: false, reason: 'inactive' };
    }
    const guess = extractBareWordGuess(msg.message);
    if (!guess) return { accepted: false, reason: 'not-bare-word' };

    // Ignore obvious non-dictionary tokens that aren't in vocab and look like noise.
    if (!isVocabWord(guess) && guess.length < 3) {
      return { accepted: false, reason: 'non-word' };
    }

    const userKey = msg.userKey || makeUserKey(msg.platform, msg.user);
    const now = Date.now();
    const last = round.lastGuessAt.get(userKey) || 0;
    if (now - last < rateLimitMs()) {
      return { accepted: false, reason: 'rate-limited' };
    }
    if (round.guessedWords.has(guess)) {
      return { accepted: false, reason: 'duplicate-word' };
    }

    round.lastGuessAt.set(userKey, now);
    round.guessedWords.add(guess);

    const current = round;
    let rank = guess === round.secret ? 1 : round.ranks[guess];
    if (typeof rank !== 'number') {
      const remote = await (deps.rankGuessRemote || rankGuessRemote)({
        apiBaseUrl: deps.getApiBaseUrl?.() || 'https://virtualdeck.app',
        secretWord: round.secret,
        guess,
        fetchImpl: deps.fetchImpl,
      });
      if (round !== current || round.status !== 'active') {
        return { accepted: false, reason: 'inactive' };
      }
      rank = remote.rank || rankOutOfVocab(round.secret, guess, getVocabulary());
    }

    const entry = {
      word: guess,
      rank,
      user: msg.user,
      displayName: msg.displayName || msg.user,
      platform: msg.platform,
      at: now,
      simulated: Boolean(msg.simulated),
    };
    round.guesses.push(entry);

    let won = false;
    if (guess === round.secret || rank === 1) {
      won = true;
      round._remainingAtWin = remainingSecNow();
      round.winner = { ...entry, label: formatWinner(entry) };
      round.status = 'revealed';
      clearTimer();
    }

    emitUpdate({ action: won ? 'win' : 'guess', lastGuess: entry });
    return { accepted: true, entry, won };
  }

  function getState() {
    return snapshot();
  }

  return {
    startRound,
    skipRound,
    revealRound,
    endRound,
    handleChatMessage,
    getState,
    on: emitter.on.bind(emitter),
    off: emitter.off.bind(emitter),
    _clearTimer: clearTimer,
  };
}

module.exports = {
  createWordGameEngine,
  DEFAULT_ROUND_DURATION_SEC,
  MIN_ROUND_DURATION_SEC,
  MAX_ROUND_DURATION_SEC,
};
