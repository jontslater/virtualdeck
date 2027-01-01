
'use strict';

const { createUnscrambleGame } = require('./unscramble');
const { createEmojiRiddlesGame } = require('./emoji-riddles');
const { createFinishSentenceGame } = require('./finish-sentence');
const { createSaveTheCandleGame } = require('./save-the-candle');
const { createThisOrThatGame } = require('./this-or-that');
const { createFiveLetterGame } = require('./five-letter');
const { createTriviaGame } = require('./trivia');
const { createChatFavoritesGame } = require('./chat-favorites');
const { createWordChainGame } = require('./word-chain');
const { createCallItGame } = require('./call-it');

function createAllGames(deps) {
  return {
    unscramble: createUnscrambleGame(deps.unscramble || deps),
    'emoji-riddles': createEmojiRiddlesGame(deps.emoji || deps),
    'finish-sentence': createFinishSentenceGame(deps.finish || deps),
    'save-the-candle': createSaveTheCandleGame(deps.candle || deps),
    'this-or-that': createThisOrThatGame(deps.thisOrThat || deps),
    'five-letter': createFiveLetterGame(deps.fiveLetter || deps),
    trivia: createTriviaGame(deps.trivia || deps),
    'chat-favorites': createChatFavoritesGame(deps.favorites || deps),
    'word-chain': createWordChainGame(deps.wordChain || deps),
    'call-it': createCallItGame(deps.callIt || deps),
  };
}

module.exports = {
  createAllGames,
  createUnscrambleGame,
  createEmojiRiddlesGame,
  createFinishSentenceGame,
  createSaveTheCandleGame,
  createThisOrThatGame,
  createFiveLetterGame,
  createTriviaGame,
  createChatFavoritesGame,
  createWordChainGame,
  createCallItGame,
};
