'use strict';

const { EventEmitter } = require('events');
const { extractBareWordGuess } = require('./message');
const { isVocabWord, pickSecretWord, getVocabulary } = require('./vocabulary');
const { prepareRoundRanks, rankGuessRemote } = require('./embeddings-client');
const { rankOutOfVocab } = require('./local-ranker');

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
   *   error: string | null,
   * }} */
  let round = null;
  const recentSecrets = [];

  function rateLimitMs() {
    return Math.max(500, Number(deps.getRateLimitMs?.() || 4000));
  }

  function topN() {
    return Math.min(30, Math.max(3, Number(deps.getTopN?.() || 12)));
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
      };
    }
    const reveal = round.status === 'revealed';
    const sorted = [...round.guesses].sort((a, b) => a.rank - b.rank || a.at - b.at);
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
    };
  }

  function emitUpdate(extra = {}) {
    const snap = snapshot();
    emitter.emit('update', { ...snap, ...extra });
    return snap;
  }

  async function startRound(opts = {}) {
    const secret =
      (opts.secretWord && String(opts.secretWord).toLowerCase().trim()) ||
      pickSecretWord(recentSecrets);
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

    emitUpdate({ action: 'start' });
    return { success: true, state: snapshot() };
  }

  async function skipRound() {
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
    round.status = 'revealed';
    emitUpdate({ action: 'reveal' });
    return { success: true, state: snapshot() };
  }

  function endRound() {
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

    const userKey = `${msg.platform}:${String(msg.user || '').toLowerCase()}`;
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

    let rank = round.ranks[guess];
    if (typeof rank !== 'number') {
      const remote = await (deps.rankGuessRemote || rankGuessRemote)({
        apiBaseUrl: deps.getApiBaseUrl?.() || 'https://virtualdeck.app',
        secretWord: round.secret,
        guess,
        fetchImpl: deps.fetchImpl,
      });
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
      round.winner = entry;
      round.status = 'revealed';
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
  };
}

module.exports = { createWordGameEngine };
