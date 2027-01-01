'use strict';

const fs = require('fs');
const path = require('path');

/**
 * Persistent Chat Games scores board.
 * Keys: `${platform}:${lowercaseUsername}`
 *
 * All score data lives on the platform-tagged row and lastWinAt tracks the latest score,
 * so pruning or removing rows by platform and age also removes their points.
 */
function createLeaderboardStore(filePath) {
  /** @type {Record<string, object>} */
  let entries = {};

  function makeKey(platform, user) {
    const p =
      platform === 'tiktok' ? 'tiktok' : platform === 'youtube' ? 'youtube' : 'twitch';
    return `${p}:${String(user || '').toLowerCase()}`;
  }

  function normalizePlatform(platform) {
    return platform === 'tiktok' ? 'tiktok' : platform === 'youtube' ? 'youtube' : 'twitch';
  }

  function load() {
    try {
      if (!filePath || !fs.existsSync(filePath)) {
        entries = {};
        return;
      }
      const raw = JSON.parse(fs.readFileSync(filePath, 'utf8'));
      entries = {};
      const list = Array.isArray(raw?.entries) ? raw.entries : Array.isArray(raw) ? raw : [];
      for (const item of list) {
        if (!item || !item.platform || !item.user) continue;
        const key = makeKey(item.platform, item.user);
        const gameScores =
          item.gameScores && typeof item.gameScores === 'object' ? { ...item.gameScores } : {};
        entries[key] = {
          key,
          user: String(item.user),
          displayName: String(item.displayName || item.user),
          platform: normalizePlatform(item.platform),
          wins: Math.max(0, Number(item.wins) || 0),
          points: Math.max(0, Number(item.points) || 0),
          gameScores,
          lastWinAt: Number(item.lastWinAt) || 0,
          lastScoreAt: Number(item.lastScoreAt) || Number(item.lastWinAt) || 0,
        };
      }
    } catch {
      entries = {};
    }
  }

  function save() {
    if (!filePath) return;
    try {
      fs.mkdirSync(path.dirname(filePath), { recursive: true });
      fs.writeFileSync(
        filePath,
        JSON.stringify({ version: 2, entries: Object.values(entries) }, null, 2),
        'utf8',
      );
    } catch (err) {
      console.warn('[ChatGames] leaderboard save failed:', err && err.message);
    }
  }

  function ensure(platform, user, displayName) {
    const key = makeKey(platform, user);
    let row = entries[key];
    if (!row) {
      row = {
        key,
        user: String(user),
        displayName: String(displayName || user),
        platform: normalizePlatform(platform),
        wins: 0,
        points: 0,
        gameScores: {},
        lastWinAt: 0,
        lastScoreAt: 0,
      };
      entries[key] = row;
    } else if (displayName) {
      row.displayName = String(displayName);
    }
    return row;
  }

  function recordWin({ platform, user, displayName, points = 0, gameId = 'word-guess' }) {
    if (!user) return getTop();
    const row = ensure(platform, user, displayName);
    row.wins += 1;
    const pts = Math.max(0, Number(points) || 0);
    if (pts) {
      row.points += pts;
      const gid = String(gameId || 'word-guess');
      row.gameScores[gid] = (Number(row.gameScores[gid]) || 0) + pts;
    }
    const t = Date.now();
    row.lastWinAt = t;
    row.lastScoreAt = t;
    save();
    return getTop();
  }

  function recordPoints({ platform, user, displayName, points = 1, gameId = 'general' }) {
    if (!user) return getTop();
    const pts = Math.max(0, Number(points) || 0);
    if (!pts) return getTop();
    const row = ensure(platform, user, displayName);
    row.points += pts;
    const gid = String(gameId || 'general');
    row.gameScores[gid] = (Number(row.gameScores[gid]) || 0) + pts;
    row.lastScoreAt = Date.now();
    // Retention pruning keys off lastWinAt, so points-only rows need it too.
    row.lastWinAt = row.lastScoreAt;
    save();
    return getTop();
  }

  function getTop(limit = 10) {
    const n = Math.max(1, Math.min(50, Number(limit) || 10));
    return Object.values(entries)
      .sort(
        (a, b) =>
          b.points - a.points ||
          b.wins - a.wins ||
          b.lastScoreAt - a.lastScoreAt ||
          a.displayName.localeCompare(b.displayName),
      )
      .slice(0, n)
      .map((e, i) => ({
        rank: i + 1,
        user: e.user,
        displayName: e.displayName,
        platform: e.platform,
        wins: e.wins,
        points: e.points,
        gameScores: { ...e.gameScores },
        lastWinAt: e.lastWinAt,
        lastScoreAt: e.lastScoreAt,
      }));
  }

  function reset() {
    entries = {};
    save();
    return getTop();
  }

  function getSnapshot(limit = 10) {
    return {
      top: getTop(limit),
      totalWinners: Object.keys(entries).length,
    };
  }

  load();

  return {
    recordWin,
    recordPoints,
    getTop,
    getSnapshot,
    reset,
    reload: load,
  };
}

module.exports = { createLeaderboardStore };
