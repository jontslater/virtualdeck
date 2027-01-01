'use strict';

/** Catalog of Chat Games (ids are stable for config + overlays). */
const CHAT_GAMES = [
  {
    id: 'word-guess',
    label: 'Word Guess',
    description: 'Guess the secret word. Closer words rank higher.',
    teamEligible: false,
  },
  {
    id: 'unscramble',
    label: 'Unscramble',
    description: 'Unscramble the jumbled letters. Category and first-letter hints unlock later.',
    teamEligible: true,
    cupEligible: true,
  },
  {
    id: 'emoji-riddles',
    label: 'Emoji Riddles',
    description: 'Guess the word or phrase from the emojis.',
    teamEligible: true,
    cupEligible: true,
  },
  {
    id: 'finish-sentence',
    label: 'Finish the Sentence',
    description: 'Fill in the blank — or free answers where Vee picks favorites.',
    teamEligible: true,
    cupEligible: true,
  },
  {
    id: 'save-the-candle',
    label: 'Save the Candle',
    description: 'Co-op hangman. Vote letters; the candle burns on wrong guesses.',
    teamEligible: true,
  },
  {
    id: 'this-or-that',
    label: 'This or That',
    description: 'Pick one of two options. Results overall and per platform.',
    teamEligible: false,
  },
  {
    id: 'five-letter',
    label: 'Shared Five-Letter Board',
    description: 'Wordle-style shared board. Any valid five-letter word counts.',
    teamEligible: false,
  },
  {
    id: 'trivia',
    label: 'Cozy Trivia',
    description: 'Easy multiple choice. Send 1–4 or the answer text.',
    teamEligible: true,
    cupEligible: true,
  },
  {
    id: 'chat-favorites',
    label: 'Chat Favorites',
    description: 'Family Feud style — chat submits, Vee guesses the board.',
    teamEligible: true,
  },
  {
    id: 'word-chain',
    label: 'Word Chain',
    description: 'Each word starts with the last letter of the previous one.',
    teamEligible: true,
  },
  {
    id: 'call-it',
    label: 'Call It!',
    description: 'Vee opens a prediction. Chat picks an outcome for free points.',
    teamEligible: false,
  },
];

const TEAM_MODES = [
  {
    id: 'none',
    label: 'No teams',
    description: 'Everyone plays for themselves.',
  },
  {
    id: 'platform-cup',
    label: 'Platform Cup',
    description: 'Twitch vs TikTok vs YouTube over 5 cup rounds.',
  },
  {
    id: 'relay',
    label: 'Cross-Platform Word Relay',
    description: 'Platforms take timed turns on Word Chain or Save the Candle.',
  },
  {
    id: 'chat-vs-vee',
    label: 'Chat vs Vee: United Front',
    description: 'All platforms as one team vs Vee.',
  },
];

function normalizeGameId(raw) {
  const id = String(raw || '').trim();
  return CHAT_GAMES.some((g) => g.id === id) ? id : 'word-guess';
}

function normalizeTeamMode(raw) {
  const id = String(raw || '').trim();
  return TEAM_MODES.some((m) => m.id === id) ? id : 'none';
}

module.exports = {
  CHAT_GAMES,
  TEAM_MODES,
  normalizeGameId,
  normalizeTeamMode,
};
