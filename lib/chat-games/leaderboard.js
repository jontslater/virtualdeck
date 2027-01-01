'use strict';

const fs = require('fs');
const path = require('path');

/**
 * Persistent Word Guess winners board.
 * Keys: `${platform}:${lowercaseUsername}`
 */
function createLeaderboardStore(filePath) {
  /** @type {Record<string, { key: string, user: string, displayName: string, platform: string, wins: number, lastWinAt: number }>} */
  let entries = {};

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
        entries[key] = {
          key,
          user: String(item.user),
          displayName: String(item.displayName || item.user),
          platform:
            item.platform === 'tiktok' ? 'tiktok' : item.platform === 'youtube' ? 'youtube' : 'twitch',
          wins: Math.max(0, Number(item.wins) || 0),
          lastWinAt: Number(item.lastWinAt) || 0,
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
        JSON.stringify({ version: 1, entries: Object.values(entries) }, null, 2),
        'utf8',
      );
    } catch (err) {
      console.warn('[ChatGames] leaderboard save failed:', err && err.message);
    }
  }

  function makeKey(platform, user) {
    const p =
      platform === 'tiktok' ? 'tiktok' : platform === 'youtube' ? 'youtube' : 'twitch';
    return `${p}:${String(user || '').toLowerCase()}`;
  }

  function recordWin({ platform, user, displayName }) {
    if (!user) return getTop();
    const key = makeKey(platform, user);
    const existing = entries[key];
    if (existing) {
      existing.wins += 1;
      existing.displayName = String(displayName || existing.displayName || user);
      existing.lastWinAt = Date.now();
    } else {
      entries[key] = {
        key,
        user: String(user),
        displayName: String(displayName || user),
        platform:
          platform === 'tiktok' ? 'tiktok' : platform === 'youtube' ? 'youtube' : 'twitch',
        wins: 1,
        lastWinAt: Date.now(),
      };
    }
    save();
    return getTop();
  }

  function getTop(limit = 10) {
    const n = Math.max(1, Math.min(50, Number(limit) || 10));
    return Object.values(entries)
      .sort((a, b) => b.wins - a.wins || b.lastWinAt - a.lastWinAt || a.displayName.localeCompare(b.displayName))
      .slice(0, n)
      .map((e, i) => ({
        rank: i + 1,
        user: e.user,
        displayName: e.displayName,
        platform: e.platform,
        wins: e.wins,
        lastWinAt: e.lastWinAt,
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
    getTop,
    getSnapshot,
    reset,
    reload: load,
  };
}

module.exports = { createLeaderboardStore };
