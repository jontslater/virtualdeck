'use strict';

const { CHAT_GAMES_FEATURE } = require('./feature-meta');
const { createChatGamesService } = require('./service');
const { createConfigStore, migrateConfig, defaultConfig } = require('./config');
const { normalizeChatMessage, extractBareWordGuess } = require('./message');
const { createWordGameEngine } = require('./word-game');
const { createTestModeInjector } = require('./test-mode');
const { createLeaderboardStore } = require('./leaderboard');
const { friendlyTikTokError, FRIENDLY_TIKTOK_NOT_FOUND } = require('./friendly-errors');
const { createYouTubeLiveSession, extractVideoId, friendlyYouTubeError } = require('./youtube-connection');
const {
  createYouTubeTokenStore,
  startInstalledAppOAuth,
  refreshAccessToken,
  revokeGoogleToken,
  resolveYouTubeOAuthCredentials,
  isYouTubeBuiltInOAuthConfigured,
} = require('./youtube-oauth');
const leaderboardModule = require('./leaderboard');
const { extractJoinCommand, makeUserKey, normalizePlatform } = require('./message');
const { buildRankMap } = require('./local-ranker');
const { getVocabulary, pickSecretWord, isVocabWord } = require('./vocabulary');
const { getThirdPartyNoticeMarkdown } = require('./notices');

module.exports = {
  ...require('./overlay-styles'),
  ...require('./guess-stream'),
  CHAT_GAMES_FEATURE,
  createChatGamesService,
  createConfigStore,
  migrateConfig,
  defaultConfig,
  normalizeChatMessage,
  extractBareWordGuess,
  extractJoinCommand,
  makeUserKey,
  normalizePlatform,
  createWordGameEngine,
  createTestModeInjector,
  createLeaderboardStore,
  createYouTubeLiveSession,
  createYouTubeTokenStore,
  extractVideoId,
  friendlyYouTubeError,
  friendlyTikTokError,
  FRIENDLY_TIKTOK_NOT_FOUND,
  startInstalledAppOAuth,
  refreshAccessToken,
  revokeGoogleToken,
  resolveYouTubeOAuthCredentials,
  isYouTubeBuiltInOAuthConfigured,
  LEADERBOARD_RETENTION_MS: leaderboardModule.LEADERBOARD_RETENTION_MS,
  buildRankMap,
  getVocabulary,
  pickSecretWord,
  isVocabWord,
  getThirdPartyNoticeMarkdown,
};
