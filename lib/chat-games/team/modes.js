'use strict';

const { EventEmitter } = require('events');
const { platformLabel } = require('../guess-stream');

const CUP_GAMES = ['unscramble', 'emoji-riddles', 'finish-sentence', 'trivia'];
const MIN_PARTICIPANTS = 3;

/**
 * Platform Cup: 5 rounds, score by % correct among participating viewers.
 * Small platforms (< MIN_PARTICIPANTS) shown as guests (no cup points).
 */
function createPlatformCup(deps = {}) {
  const emitter = new EventEmitter();
  let state = null;

  function connectedPlatforms() {
    return (deps.getConnectedPlatforms?.() || ['twitch', 'tiktok', 'youtube']).filter(Boolean);
  }

  function start(opts = {}) {
    const platforms = connectedPlatforms();
    if (platforms.length <= 1) {
      return { success: false, error: 'Need multiple platforms for Platform Cup', fallback: 'chat-vs-vee' };
    }
    state = {
      mode: 'platform-cup',
      status: 'active',
      round: 0,
      maxRounds: Number(opts.rounds || 5),
      schedule: [],
      scores: Object.fromEntries(platforms.map((p) => [p, { cupPoints: 0, rounds: [] }])),
      platforms,
      lastResult: null,
    };
    for (let i = 0; i < state.maxRounds; i += 1) {
      state.schedule.push(CUP_GAMES[i % CUP_GAMES.length]);
    }
    emitter.emit('update', getState());
    return { success: true, state: getState(), nextGame: state.schedule[0] };
  }

  function recordRound({ gameId, correctByPlatform, participantsByPlatform }) {
    if (!state || state.status !== 'active') return getState();
    state.round += 1;
    const rates = [];
    for (const p of state.platforms) {
      const parts = Number(participantsByPlatform?.[p] || 0);
      const correct = Number(correctByPlatform?.[p] || 0);
      const guest = parts > 0 && parts < MIN_PARTICIPANTS;
      const rate = parts > 0 ? correct / parts : 0;
      rates.push({ platform: p, parts, correct, rate, guest });
      state.scores[p].rounds.push({ gameId, parts, correct, rate, guest });
    }
    // Award 3/2/1 to non-guest platforms by rate
    const ranked = rates.filter((r) => !r.guest && r.parts > 0).sort((a, b) => b.rate - a.rate);
    const pts = [3, 2, 1];
    ranked.forEach((r, i) => {
      if (pts[i]) state.scores[r.platform].cupPoints += pts[i];
    });
    state.lastResult = { rates, ranked };
    if (state.round >= state.maxRounds) state.status = 'finished';
    emitter.emit('update', getState());
    return getState();
  }

  function nextGameId() {
    if (!state || state.status !== 'active') return null;
    return state.schedule[state.round] || null;
  }

  function getState() {
    if (!state) return { mode: 'platform-cup', status: 'idle' };
    return {
      ...state,
      lights: state.platforms.map((p) => ({
        platform: p,
        label: platformLabel(p),
        cupPoints: state.scores[p].cupPoints,
      })),
    };
  }

  function end() {
    state = null;
    emitter.emit('update', getState());
    return getState();
  }

  return { start, recordRound, nextGameId, getState, end, on: emitter.on.bind(emitter), off: emitter.off.bind(emitter) };
}

/**
 * Cross-platform relay: platforms rotate every turnMs on word-chain / save-the-candle.
 */
function createRelayController(deps = {}) {
  const emitter = new EventEmitter();
  let state = null;
  let timer = null;

  function clear() {
    if (timer) clearInterval(timer);
    timer = null;
  }

  function start(opts = {}) {
    clear();
    let platforms = (deps.getConnectedPlatforms?.() || ['twitch', 'tiktok', 'youtube']).filter(Boolean);
    if (platforms.length <= 1) {
      return { success: false, error: 'Need multiple platforms for relay', fallback: 'chat-vs-vee' };
    }
    state = {
      mode: 'relay',
      status: 'active',
      platforms,
      index: 0,
      turnMs: Math.min(30000, Math.max(25000, Number(opts.turnMs || 28000))),
      goal: Number(opts.goal || 15),
      gameId: opts.gameId === 'save-the-candle' ? 'save-the-candle' : 'word-chain',
    };
    timer = setInterval(() => {
      if (!state) return;
      state.index = (state.index + 1) % state.platforms.length;
      emitter.emit('turn', { platform: state.platforms[state.index], ...getState() });
      emitter.emit('update', getState());
    }, state.turnMs);
    if (typeof timer.unref === 'function') timer.unref();
    emitter.emit('update', getState());
    return { success: true, state: getState() };
  }

  function currentPlatform() {
    return state ? state.platforms[state.index] : null;
  }

  function getState() {
    if (!state) return { mode: 'relay', status: 'idle' };
    return {
      ...state,
      currentPlatform: state.platforms[state.index],
      label: platformLabel(state.platforms[state.index]),
    };
  }

  function end() {
    clear();
    state = null;
    emitter.emit('update', getState());
    return getState();
  }

  return { start, currentPlatform, getState, end, on: emitter.on.bind(emitter), off: emitter.off.bind(emitter) };
}

/**
 * Chat vs Vee: united platforms vs host. Contribution bars normalized by participation.
 */
function createChatVsVee(deps = {}) {
  const emitter = new EventEmitter();
  let state = null;

  function start(opts = {}) {
    const platforms = (deps.getConnectedPlatforms?.() || ['twitch', 'tiktok', 'youtube']).filter(Boolean);
    state = {
      mode: 'chat-vs-vee',
      status: 'active',
      platforms,
      rewardText: String(opts.rewardText || '').slice(0, 120),
      contribution: Object.fromEntries(platforms.map((p) => [p, { score: 0, participants: 0 }])),
      chatScore: 0,
      veeScore: 0,
    };
    emitter.emit('update', getState());
    return { success: true, state: getState() };
  }

  function addChatPoints(platform, points, participantKey) {
    if (!state) return getState();
    const p = state.contribution[platform];
    if (!p) return getState();
    p.score += Number(points) || 0;
    if (participantKey) p.participants += 1;
    state.chatScore += Number(points) || 0;
    emitter.emit('update', getState());
    return getState();
  }

  function addVeePoints(points) {
    if (!state) return getState();
    state.veeScore += Number(points) || 0;
    emitter.emit('update', getState());
    return getState();
  }

  function getState() {
    if (!state) return { mode: 'chat-vs-vee', status: 'idle' };
    const bars = state.platforms.map((p) => {
      const row = state.contribution[p];
      const norm = row.participants > 0 ? row.score / row.participants : 0;
      return { platform: p, label: platformLabel(p), score: row.score, participants: row.participants, normalized: norm };
    });
    return { ...state, bars };
  }

  function end() {
    state = null;
    emitter.emit('update', getState());
    return getState();
  }

  return { start, addChatPoints, addVeePoints, getState, end, on: emitter.on.bind(emitter), off: emitter.off.bind(emitter) };
}

module.exports = {
  CUP_GAMES,
  MIN_PARTICIPANTS,
  createPlatformCup,
  createRelayController,
  createChatVsVee,
};
