'use strict';

const fs = require('fs');
const { CHAT_GAMES_FEATURE } = require('./feature-meta');

const CONFIG_VERSION = 3;

function defaultConfig() {
  return {
    version: CONFIG_VERSION,
    featureDisplayName: CHAT_GAMES_FEATURE.displayName,
    /** Master beta toggle — off by default; Twitch/TikTok/YouTube untouched when false. */
    enabled: false,
    /**
     * Pro gating hook for a later release. Service checks this + CHAT_GAMES_FEATURE.requiresPro.
     * Leave false so the friend beta is usable without a Pro license.
     */
    requiresPro: false,
    /** Per-platform intake toggles (unified stream still normalizes all enabled sources). */
    platforms: {
      twitch: true,
      tiktok: true,
      youtube: true,
    },
    /** Any public TikTok LIVE uniqueId (read-only). Not limited to the streamer's own account. */
    tiktokUsername: '',
    /** Optional YouTube live video URL/ID when not using "my active broadcast". */
    youtubeVideoUrl: '',
    /** OBS / overlay skin: clean | cards | glow | arcade | cozy */
    overlayStyle: 'clean',
    /** Active Chat Game id (see game-catalog). */
    activeGameId: 'word-guess',
    /** none | platform-cup | relay | chat-vs-vee */
    teamMode: 'none',
    teamRewardText: '',
    roundWarningSec: 10,
    roundDurationSec: 90,
    roundGraceSec: 15,
    pointsPerCorrect: 10,
    /** Optional per-streamer color overrides, e.g. { accent: '#ff8800' }. */
    overlayColors: {},
    /** Inject simulated Twitch + TikTok + YouTube chat (including bare-word guesses). */
    testMode: false,
    testModeIntervalMs: 2200,
    /** Site base for short-lived Euler / embeddings tokens. */
    apiBaseUrl:
      (typeof process !== 'undefined' &&
        process.env &&
        String(process.env.VD_CHAT_GAMES_API_BASE || '').replace(/\/$/, '')) ||
      'https://virtualdeck.app',
    wordGame: {
      rateLimitMs: 4000,
      topGuessesShown: 12,
      maxFeedMessages: 200,
      /** Active-round countdown length in seconds (default 3 minutes). */
      roundDurationSec: 180,
    },
  };
}

function migrateConfig(raw) {
  const base = defaultConfig();
  if (!raw || typeof raw !== 'object') return base;
  const wordGame = {
    ...base.wordGame,
    ...(raw.wordGame && typeof raw.wordGame === 'object' ? raw.wordGame : {}),
  };
  wordGame.rateLimitMs = Math.max(500, Number(wordGame.rateLimitMs) || base.wordGame.rateLimitMs);
  wordGame.topGuessesShown = Math.min(
    30,
    Math.max(3, Number(wordGame.topGuessesShown) || base.wordGame.topGuessesShown),
  );
  wordGame.maxFeedMessages = Math.min(
    500,
    Math.max(50, Number(wordGame.maxFeedMessages) || base.wordGame.maxFeedMessages),
  );
  wordGame.roundDurationSec = Math.min(
    900,
    Math.max(30, Number(wordGame.roundDurationSec) || base.wordGame.roundDurationSec),
  );

  const platformsIn = raw.platforms && typeof raw.platforms === 'object' ? raw.platforms : {};
  const platforms = {
    twitch: platformsIn.twitch !== false,
    tiktok: platformsIn.tiktok !== false,
    youtube: platformsIn.youtube !== false,
  };

  const next = {
    ...base,
    ...raw,
    version: CONFIG_VERSION,
    featureDisplayName: String(raw.featureDisplayName || base.featureDisplayName).trim() || base.featureDisplayName,
    enabled: Boolean(raw.enabled),
    requiresPro: Boolean(raw.requiresPro),
    platforms,
    tiktokUsername: String(raw.tiktokUsername || '')
      .trim()
      .replace(/^@/, '')
      .slice(0, 64),
    youtubeVideoUrl: String(raw.youtubeVideoUrl || '').trim().slice(0, 256),
    overlayStyle: require('./overlay-styles').normalizeChatOverlayStyle(raw.overlayStyle),
    activeGameId: require('./game-catalog').normalizeGameId(raw.activeGameId),
    teamMode: require('./game-catalog').normalizeTeamMode(raw.teamMode),
    teamRewardText: String(raw.teamRewardText || '').slice(0, 120),
    roundWarningSec: Math.min(30, Math.max(0, raw.roundWarningSec == null || !Number.isFinite(Number(raw.roundWarningSec)) ? 10 : Number(raw.roundWarningSec))),
    roundDurationSec: Math.min(120, Math.max(60, Number(raw.roundDurationSec) || 90)),
    roundGraceSec: Math.min(60, Math.max(15, Number(raw.roundGraceSec) || 15)),
    pointsPerCorrect: Math.min(100, Math.max(1, Number(raw.pointsPerCorrect) || 10)),
    overlayColors: require('./overlay-styles').normalizeChatOverlayColors(raw.overlayColors),
    testMode: Boolean(raw.testMode),
    testModeIntervalMs: Math.min(
      15000,
      Math.max(800, Number(raw.testModeIntervalMs) || base.testModeIntervalMs),
    ),
    apiBaseUrl: String(raw.apiBaseUrl || base.apiBaseUrl).replace(/\/$/, '') || base.apiBaseUrl,
    wordGame,
  };
  return next;
}

function createConfigStore(configPath) {
  function load() {
    try {
      if (fs.existsSync(configPath)) {
        return migrateConfig(JSON.parse(fs.readFileSync(configPath, 'utf8')));
      }
    } catch (err) {
      console.error('[ChatGames] config load failed:', err && err.message);
    }
    return migrateConfig({});
  }

  function save(cfg) {
    const migrated = migrateConfig(cfg);
    try {
      fs.writeFileSync(configPath, JSON.stringify(migrated, null, 2), 'utf8');
    } catch (err) {
      console.error('[ChatGames] config save failed:', err && err.message);
    }
    return migrated;
  }

  return { load, save, migrateConfig, defaultConfig };
}

module.exports = {
  CONFIG_VERSION,
  defaultConfig,
  migrateConfig,
  createConfigStore,
};
