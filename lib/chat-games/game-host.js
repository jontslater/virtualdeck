'use strict';

const { EventEmitter } = require('events');
const content = require('./content');
const { CHAT_GAMES, TEAM_MODES, normalizeGameId, normalizeTeamMode } = require('./game-catalog');
const R = require('./games/round-games');
const C = require('./games/coop-games');
const T = require('./team/modes');
const { messageTime } = require('./round-collector');

/** Runs one game at a time (Word Guess stays in the service) and layers team modes on top. */
function createGameHost(deps = {}) {
  const emitter = new EventEmitter();
  const now = deps.now || Date.now;
  const shared = {
    ...deps,
    now,
    content: deps.content || content,
    award: (a) => {
      // Simulated chat never lands on the saved leaderboard.
      if (!a.simulated) deps.leaderboard?.recordPoints(a);
    },
  };
  const list = [R.createUnscrambleGame, R.createEmojiRiddlesGame, R.createFinishSentenceGame, C.createSaveTheCandleGame,
    R.createThisOrThatGame, C.createFiveLetterGame, R.createTriviaGame, R.createChatFavoritesGame, C.createWordChainGame, R.createCallItGame];
  const games = Object.fromEntries(list.map((f) => { const g = f(shared); return [g.id, g]; }));

  let activeGameId = 'word-guess';
  let teamMode = 'none';
  let team = null;
  let fallback = false;
  let relayTurn = 0;

  const game = () => games[activeGameId] || null;
  const update = (action = 'update') => emitter.emit('update', { action });
  const platforms = () => deps.getConnectedPlatforms?.() || ['twitch', 'tiktok', 'youtube'];

  function buildTeam() {
    const ps = platforms();
    fallback = (teamMode === 'platform-cup' || teamMode === 'relay') && ps.length < 2;
    const mode = fallback ? 'chat-vs-vee' : teamMode;
    const reward = { rewardText: deps.getRewardText?.() || '' };
    if (mode === 'platform-cup') team = T.createPlatformCup(ps);
    else if (mode === 'relay') team = T.createRelay(ps, { now, turnMs: deps.relayTurnMs });
    else if (mode === 'chat-vs-vee') team = T.createChatVsVee(['twitch', 'tiktok', 'youtube'], reward);
    else team = null;
  }

  const relayOn = () => team && team.mode === 'relay' && T.RELAY_GAMES.includes(activeGameId);

  for (const g of Object.values(games)) {
    g.on('update', (s) => {
      if (g.id !== activeGameId) return;
      if (s.action === 'reveal' && team && team.record) team.record(s.results);
      if (s.action === 'tick' && relayOn() && team.turnIndex() !== relayTurn) {
        relayTurn = team.turnIndex();
        g.act('next-turn');
      }
      update(s.action);
    });
  }

  function setActiveGame(id) {
    const next = normalizeGameId(id);
    if (next !== activeGameId) {
      const prev = game();
      activeGameId = next;
      if (prev) prev.end();
    }
    update();
    return activeGameId;
  }

  function setTeamMode(mode) {
    if (relayOn() && game()) game().end();
    teamMode = normalizeTeamMode(mode);
    buildTeam();
    update();
    return teamMode;
  }

  function handleGuess(g) {
    const cur = game();
    if (!cur) return { accepted: false, reason: 'word-guess-owned' };
    if (relayOn()) {
      const t = messageTime(g, now());
      if (team.platformAt(t) !== g.platform) return { accepted: false, reason: 'not-your-turn' };
      const res = cur.handleGuess(g);
      if (res.accepted) team.accept(g.platform, t);
      return res;
    }
    return cur.handleGuess(g);
  }

  function startRound(payload, skip) {
    if (teamMode !== 'none' && (!team || fallback)) buildTeam();
    let opts = { ...payload };
    if (team && team.mode === 'platform-cup') {
      if (!team.nextGame()) buildTeam();
      setActiveGame(team.nextGame());
      opts = { ...opts, mode: 'blank' };
    }
    if (team && team.mode === 'relay') {
      if (!T.RELAY_GAMES.includes(activeGameId)) setActiveGame('word-chain');
      team.restart();
      relayTurn = 0;
      opts = { ...opts, goal: team.goal, windowMs: team.turnMs + 5000 };
    }
    const cur = game();
    if (!cur) return { success: false, error: 'Choose a game first.' };
    return skip ? cur.skip(opts) : cur.start(opts);
  }

  function control(action, payload = {}) {
    const { action: _a, ...opts } = payload;
    if (action === 'game-start') return startRound(opts, false);
    if (action === 'game-skip') return startRound(opts, true);
    const cur = game();
    if (!cur) return { success: false, error: 'Use the Word Guess controls for Word Guess.' };
    if (action === 'game-reveal') return cur.reveal();
    if (action === 'game-end') return cur.end();
    return cur.act(action, opts);
  }

  function getPublicState() {
    const cur = game();
    const active = cur ? cur.getState() : null;
    if (active && active.results) active.results = { ...active.results, awarded: active.results.awarded.slice(0, 6) };
    return {
      catalog: CHAT_GAMES,
      teamModes: TEAM_MODES,
      categories: Object.keys(shared.content.WORD_CHAIN_CATEGORIES),
      activeGameId,
      teamMode,
      team: team ? { ...team.getState(cur ? cur.progress() : null), fallback } : null,
      active,
    };
  }

  return {
    games, setActiveGame, setTeamMode, handleGuess, control, getPublicState,
    getPanelState: () => (game() ? game().getPanel() : null),
    shouldMask: (text) => Boolean(game() && game().shouldMask(text)),
    getTestHints: () => {
      const h = game() && game().getTestHints();
      return h && relayOn() ? { ...h, platform: team.platformAt(now()) } : h;
    },
    setReward: (t) => { if (team && team.setReward) { team.setReward(t); update(); } },
    getActiveGameId: () => activeGameId,
    getTeamMode: () => teamMode,
    endAll: () => { if (game()) game().end(); team = null; },
    on: emitter.on.bind(emitter),
  };
}

module.exports = { createGameHost };
