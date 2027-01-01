'use strict';

const { platformLabel } = require('../guess-stream');

const CUP_GAMES = ['unscramble', 'emoji-riddles', 'finish-sentence', 'trivia', 'unscramble'];
const RELAY_GAMES = ['word-chain', 'save-the-candle'];
const MIN_PARTICIPANTS = 3;
const CUP_POINTS = [3, 2, 1];
const COLORS = { twitch: '#9146ff', tiktok: '#25f4ee', youtube: '#ff0033' };

/** Rank platforms by share of participants who were right. Ties share a place. */
function scoreCupRound(byPlatform, correctByPlatform, platforms) {
  const rows = platforms
    .filter((p) => (byPlatform[p] || 0) > 0)
    .map((p) => {
      const players = byPlatform[p];
      const correct = Math.min(players, correctByPlatform[p] || 0);
      return { platform: p, players, correct, rate: correct / players, guest: players < MIN_PARTICIPANTS, points: 0 };
    })
    .sort((a, b) => a.guest - b.guest || b.rate - a.rate);
  let place = 0;
  rows.filter((r) => !r.guest).forEach((r, i, all) => {
    if (i > 0 && r.rate < all[i - 1].rate) place = i;
    r.points = r.correct > 0 ? CUP_POINTS[place] || 0 : 0;
  });
  return rows;
}

function createPlatformCup(platforms) {
  const totals = Object.fromEntries(platforms.map((p) => [p, 0]));
  const seen = new Set();
  let round = 0;
  let last = [];
  const done = () => round >= CUP_GAMES.length;
  return {
    mode: 'platform-cup',
    nextGame: () => CUP_GAMES[round] || null,
    record({ byPlatform = {}, correctByPlatform = {}, noContest }) {
      if (done() || noContest) return;
      round += 1;
      last = scoreCupRound(byPlatform, correctByPlatform, platforms);
      for (const r of last) { totals[r.platform] += r.points; seen.add(r.platform); }
    },
    getState() {
      const rows = platforms.filter((p) => seen.has(p)).map((p) => {
        const l = last.find((r) => r.platform === p);
        return { platform: p, label: platformLabel(p), color: COLORS[p], points: totals[p], rate: l ? Math.round(l.rate * 100) : null, guest: Boolean(l && l.guest) };
      }).sort((a, b) => b.points - a.points);
      const top = rows.filter((r) => r.points > 0 && r.points === rows[0].points);
      return { mode: 'platform-cup', round, maxRounds: CUP_GAMES.length, finished: done(), nextGame: CUP_GAMES[round] || null, rows, winners: done() ? top.map((r) => r.label) : [] };
    },
  };
}

/** Turns are derived from time, so a delayed message counts for the turn it was sent in. */
function createRelay(platforms, { now = Date.now, turnMs = 28000, goal = 15 } = {}) {
  const ms = Math.min(30000, Math.max(25000, turnMs));
  let startAt = now();
  let order = platforms.slice();
  const counts = {};
  const indexAt = (t) => Math.max(0, Math.floor((t - startAt) / ms));
  const platformAt = (t) => order[indexAt(t) % order.length];
  return {
    mode: 'relay',
    turnMs: ms,
    goal,
    restart() { startAt = now(); for (const k of Object.keys(counts)) delete counts[k]; },
    platformAt,
    turnIndex: () => indexAt(now()),
    accept(platform, t) {
      if (platformAt(t) !== platform) return false;
      counts[platform] = (counts[platform] || 0) + 1;
      return true;
    },
    getState(progress) {
      const t = now();
      const i = indexAt(t);
      const cur = platformAt(t);
      return {
        mode: 'relay', current: cur, label: platformLabel(cur), color: COLORS[cur],
        next: platformLabel(order[(i + 1) % order.length]),
        remainingSec: Math.ceil((startAt + (i + 1) * ms - t) / 1000),
        rows: order.filter((p) => counts[p]).map((p) => ({ platform: p, label: platformLabel(p), color: COLORS[p], count: counts[p] })),
        progress: progress || { value: 0, goal, label: 'words', won: false },
      };
    },
  };
}

function createChatVsVee(platforms, { rewardText = '' } = {}) {
  let chat = 0;
  let vee = 0;
  const stats = {};
  return {
    mode: 'chat-vs-vee',
    setReward(text) { rewardText = String(text || '').slice(0, 100); },
    record({ byPlatform = {}, correctByPlatform = {}, chatWon, veeShare, noContest }) {
      const players = Object.values(byPlatform).reduce((a, b) => a + b, 0);
      if (noContest || !players) return;
      const right = Object.values(correctByPlatform).reduce((a, b) => a + b, 0);
      let won;
      if (chatWon !== undefined) won = chatWon;
      else if (veeShare !== undefined) won = veeShare < 0.5;
      else won = right / players >= 0.5;
      if (won) chat += 1; else vee += 1;
      for (const p of platforms) {
        if (!byPlatform[p]) continue;
        const s = stats[p] || (stats[p] = { players: 0, right: 0 });
        s.players += byPlatform[p];
        s.right += Math.min(byPlatform[p], correctByPlatform[p] || 0);
      }
    },
    getState() {
      return {
        mode: 'chat-vs-vee', chat, vee, rewardText,
        rows: platforms.filter((p) => stats[p]).map((p) => ({ platform: p, label: platformLabel(p), color: COLORS[p], players: stats[p].players, rate: Math.round((stats[p].right / stats[p].players) * 100) })),
      };
    },
  };
}

module.exports = { CUP_GAMES, RELAY_GAMES, MIN_PARTICIPANTS, COLORS, scoreCupRound, createPlatformCup, createRelay, createChatVsVee };
