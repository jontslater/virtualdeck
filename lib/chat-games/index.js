'use strict';

const { CHAT_GAMES_FEATURE } = require('./feature-meta');
const { createChatGamesService } = require('./service');
const { createConfigStore, migrateConfig, defaultConfig } = require('./config');
const { normalizeChatMessage, extractBareWordGuess } = require('./message');
const { createWordGameEngine } = require('./word-game');
const { createTestModeInjector } = require('./test-mode');
const { buildRankMap } = require('./local-ranker');
const { getVocabulary, pickSecretWord, isVocabWord } = require('./vocabulary');
const { getThirdPartyNoticeMarkdown } = require('./notices');

module.exports = {
  CHAT_GAMES_FEATURE,
  createChatGamesService,
  createConfigStore,
  migrateConfig,
  defaultConfig,
  normalizeChatMessage,
  extractBareWordGuess,
  createWordGameEngine,
  createTestModeInjector,
  buildRankMap,
  getVocabulary,
  pickSecretWord,
  isVocabWord,
  getThirdPartyNoticeMarkdown,
};
