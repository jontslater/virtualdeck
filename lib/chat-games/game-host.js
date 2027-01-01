'use strict';

const { EventEmitter } = require('events');
const { createAllGames } = require('./games');
const { CHAT_GAMES, TEAM_MODES, normalizeGameId, normalizeTeamMode } = require('./game-catalog');
const { createPlatformCup, createRelayController, createChatVsVee } = require('./team/modes');
const content = require('./content');

function roundTiming(deps) {
  return {
    getWarningMs: () => deps.getWarningMs?.() ?? 10000,
    getRoundMs: () => deps.getRoundMs?.() ?? 90000,
    getGraceMs: () => deps.getGraceMs?.() ?? 15000,
    getYoutubePollDelayMs: () => deps.getYoutubePollDelayMs?.() ?? 8000,
    pointsPerCorrect: () => Number(deps.getPointsPerCorrect?.() ?? 10),
  };
}

/**
 * Owns every Chat Game except Word Guess (kept in service for compatibility),
 * plus team-mode controllers. Routes guesses to the single active non-word game.
 */
function createGameHost(deps = {}) {
  const emitter = new EventEmitter();
  const leaderboard = deps.leaderboard;
  const timing = roundTiming(deps);

  function shellDeps(extra = {}) {
    return {
      leaderboard,
      getWarningMs: timing.getWarningMs,
      getRoundMs: timing.getRoundMs,
      getGraceMs: timing.getGraceMs,
      getYoutubePollDelayMs: timing.getYoutubePollDelayMs,
      get pointsPerCorrect() {
        return timing.pointsPerCorrect();
      },
      ...extra,
    };
  }

  const games = createAllGames({
    unscramble: shellDeps({ getBank: () => content.UNSCRAMBLE_WORDS }),
    emoji: shellDeps({ getBank: () => content.EMOJI_RIDDLES }),
    finish: shellDeps({
      getBank: () => content.SENTENCES,
      getFreePrompts: () => content.FREE_PROMPTS,
    }),
    candle: shellDeps({ getBank: () => content.UNSCRAMBLE_WORDS }),
    thisOrThat: shellDeps({
      getBank: () => content.THIS_OR_THAT,
      getRoundMs: () => Math.min(60000, timing.getRoundMs()),
    }),
    fiveLetter: shellDeps({
      getAnswers: () => content.WORDLE_ANSWERS,
      getGuesses: () => content.WORDLE_GUESSES,
    }),
    trivia: shellDeps({ getBank: () => content.TRIVIA }),
    favorites: shellDeps({ getPrompts: () => content.FAVORITES_PROMPTS }),
    wordChain: shellDeps({
      getCommonWords: () => content.COMMON_WORDS,
      getCategoryWords: (cat) => content.WORD_CHAIN_CATEGORIES[cat] || [],
    }),
    callIt: shellDeps(),
  });

  let activeGameId = 'word-guess';
  let teamMode = 'none';
  const cup = createPlatformCup({ getConnectedPlatforms: () => deps.getConnectedPlatforms?.() || [] });
  const relay = createRelayController({ getConnectedPlatforms: () => deps.getConnectedPlatforms?.() || [] });
  const vsVee = createChatVsVee({ getConnectedPlatforms: () => deps.getConnectedPlatforms?.() || [] });

  const lastScoredRound = new Map();

  function scoreTeamModes(gameId, state) {
    if (!state || state.status !== 'revealed') return;
    const key = `${gameId}:${state.roundId || 0}`;
    if (lastScoredRound.get(gameId) === key) return;
    lastScoredRound.set(gameId, key);

    if (teamMode === 'chat-vs-vee') {
      for (const a of state.results?.awarded || []) {
        vsVee.addChatPoints(a.platform, a.points || timing.pointsPerCorrect(), a.userKey);
      }
      // Host "scores" when board slots remain unrevealed (favorites) or when she marks outcomes.
      if (gameId === 'chat-favorites' && state.overlay?.board) {
        const missed = state.overlay.board.filter((b) => !b.revealed).length;
        if (missed) vsVee.addVeePoints(missed * 5);
      }
    }

    if (teamMode === 'platform-cup' && cup.getState().status === 'active') {
      const awarded = state.results?.awarded || [];
      const byPlat = {};
      const parts = { ...(state.byPlatform || {}) };
      for (const a of awarded) {
        byPlat[a.platform] = (byPlat[a.platform] || 0) + 1;
      }
      // Participants: prefer collector byPlatform totals; fall back to awarded platforms.
      if (!Object.keys(parts).length) {
        for (const a of awarded) parts[a.platform] = (parts[a.platform] || 0) + 1;
      }
      cup.recordRound({
        gameId,
        correctByPlatform: byPlat,
        participantsByPlatform: parts,
      });
      const next = cup.nextGameId();
      if (next && next !== activeGameId) {
        // Soft schedule hint only — Vee still presses Start for the next cup game.
        emitter.emit('update', { gameId: activeGameId, state: getPublicState(), cupNext: next });
      }
    }
  }

  for (const g of Object.values(games)) {
    g.on('update', (state) => {
      scoreTeamModes(g.id, state);
      emitter.emit('update', { gameId: g.id, state: getPublicState() });
    });
  }

  relay.on('turn', ({ platform }) => {
    if (activeGameId === 'word-chain' && games['word-chain'].setRelayPlatform) {
      games['word-chain'].setRelayPlatform(platform);
    }
    if (activeGameId === 'save-the-candle' && games['save-the-candle'].setRelayPlatform) {
      games['save-the-candle'].setRelayPlatform(platform);
    }
  });

  function getGame(id = activeGameId) {
    if (id === 'word-guess') return null;
    return games[id] || null;
  }

  function setActiveGame(id) {
    activeGameId = normalizeGameId(id);
    for (const [gid, g] of Object.entries(games)) {
      if (gid !== activeGameId && g.getState()?.status && g.getState().status !== 'idle') {
        try { g.end(); } catch { /* ignore */ }
      }
    }
    emitter.emit('update', { gameId: activeGameId, state: getPublicState() });
    return activeGameId;
  }

  function setTeamMode(mode) {
    teamMode = normalizeTeamMode(mode);
    cup.end();
    relay.end();
    vsVee.end();
    lastScoredRound.clear();

    if (teamMode === 'platform-cup') {
      const r = cup.start();
      if (!r.success && r.fallback === 'chat-vs-vee') {
        teamMode = 'chat-vs-vee';
        vsVee.start({ rewardText: deps.getRewardText?.() || '' });
      }
    } else if (teamMode === 'relay') {
      const r = relay.start({
        gameId: activeGameId === 'save-the-candle' ? 'save-the-candle' : 'word-chain',
      });
      if (!r.success && r.fallback === 'chat-vs-vee') {
        teamMode = 'chat-vs-vee';
        vsVee.start({ rewardText: deps.getRewardText?.() || '' });
      } else if (r.success) {
        const plat = relay.currentPlatform();
        if (activeGameId === 'word-chain') games['word-chain'].setRelayPlatform?.(plat);
        if (activeGameId === 'save-the-candle') games['save-the-candle'].setRelayPlatform?.(plat);
      }
    } else if (teamMode === 'chat-vs-vee') {
      vsVee.start({ rewardText: deps.getRewardText?.() || '' });
    }

    emitter.emit('update', { gameId: activeGameId, state: getPublicState() });
    return teamMode;
  }

  function handleGuess(guess) {
    if (activeGameId === 'word-guess') return { accepted: false, reason: 'word-guess-owned' };
    const g = getGame();
    if (!g) return { accepted: false, reason: 'no-game' };
    if (teamMode === 'relay' && (activeGameId === 'word-chain' || activeGameId === 'save-the-candle')) {
      const turn = relay.currentPlatform();
      if (turn && guess.platform !== turn) return { accepted: false, reason: 'not-your-turn' };
    }
    return g.handleGuess(guess);
  }

  async function control(action, payload = {}) {
    if (action === 'set-game') return { success: true, activeGameId: setActiveGame(payload.gameId) };
    if (action === 'set-team-mode') return { success: true, teamMode: setTeamMode(payload.teamMode) };

    if (payload.gameId) setActiveGame(payload.gameId);
    if (activeGameId === 'word-guess') return { success: false, error: 'Use word-* actions for Word Guess' };

    const g = getGame();
    if (!g) return { success: false, error: 'Unknown game' };

    if (action === 'game-start') {
      const opts = { ...payload };
      if (teamMode === 'relay') {
        opts.relayPlatform = relay.currentPlatform();
        if (activeGameId === 'word-chain' && !opts.goal) opts.goal = 15;
      }
      if (teamMode === 'platform-cup') {
        const next = cup.nextGameId();
        if (next && next !== activeGameId) setActiveGame(next);
      }
      return (getGame() || g).start(opts);
    }
    if (action === 'game-skip') return g.skip ? g.skip(payload) : g.start(payload);
    if (action === 'game-reveal') return g.reveal();
    if (action === 'game-end') return g.end();
    if (action === 'favorites-build' && g.buildBoard) return { success: true, board: g.buildBoard() };
    if (action === 'favorites-vee-guesses' && g.setVeeGuesses) return g.setVeeGuesses(payload.guesses || []);
    if (action === 'finish-favorites' && g.setFavorites) return g.setFavorites(payload.favorites || []);
    if (action === 'call-it-lock' && g.lock) return g.lock();
    if (action === 'call-it-mark' && g.markCorrect) {
      const res = g.markCorrect(payload.outcome);
      if (teamMode === 'chat-vs-vee' && res.success) {
        // Wrong callers boost Vee a little for fun; correct already awarded chat points.
        vsVee.addVeePoints(5);
      }
      return res;
    }
    return { success: false, error: `Unknown game action: ${action}` };
  }

  function getPublicState() {
    const g = getGame();
    return {
      catalog: CHAT_GAMES,
      teamModes: TEAM_MODES,
      activeGameId,
      teamMode,
      team: {
        cup: cup.getState(),
        relay: relay.getState(),
        vsVee: vsVee.getState(),
      },
      active: g ? g.getState() : { id: 'word-guess', status: 'delegated' },
      games: Object.fromEntries(Object.entries(games).map(([id, game]) => [id, game.getState()])),
    };
  }

  function getTestHints() {
    const g = getGame();
    return g && typeof g.getTestHints === 'function' ? g.getTestHints() : null;
  }

  function endAll() {
    for (const g of Object.values(games)) {
      try { g.end(); } catch { /* ignore */ }
    }
    cup.end();
    relay.end();
    vsVee.end();
  }

  return {
    CHAT_GAMES,
    TEAM_MODES,
    games,
    setActiveGame,
    setTeamMode,
    handleGuess,
    control,
    getPublicState,
    getTestHints,
    getActiveGameId: () => activeGameId,
    getTeamMode: () => teamMode,
    endAll,
    on: emitter.on.bind(emitter),
    off: emitter.off.bind(emitter),
  };
}

module.exports = { createGameHost };
