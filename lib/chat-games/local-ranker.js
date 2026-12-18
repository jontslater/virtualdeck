'use strict';

const { getVocabulary } = require('./vocabulary');

/**
 * Deterministic offline ranker for test mode / when the embeddings API is unavailable.
 * Not semantic — character n-gram overlap — but stable and good enough to exercise UI.
 */

function ngrams(word, n = 2) {
  const s = `^${String(word || '').toLowerCase()}$`;
  const out = new Set();
  for (let i = 0; i <= s.length - n; i += 1) out.add(s.slice(i, i + n));
  return out;
}

function similarity(a, b) {
  const A = ngrams(a);
  const B = ngrams(b);
  if (!A.size || !B.size) return 0;
  let inter = 0;
  for (const g of A) if (B.has(g)) inter += 1;
  return (2 * inter) / (A.size + B.size);
}

function buildRankMap(secretWord, vocabulary = getVocabulary()) {
  const secret = String(secretWord || '').toLowerCase();
  const scored = vocabulary.map((word) => ({
    word,
    score: word === secret ? 1 : similarity(secret, word),
  }));
  scored.sort((a, b) => b.score - a.score || a.word.localeCompare(b.word));
  /** @type {Record<string, number>} */
  const ranks = {};
  scored.forEach((row, index) => {
    ranks[row.word] = index + 1;
  });
  return { ranks, method: 'local-ngram', wordCount: vocabulary.length };
}

function rankOutOfVocab(secretWord, guess, vocabulary = getVocabulary()) {
  const secret = String(secretWord || '').toLowerCase();
  const g = String(guess || '').toLowerCase();
  const score = similarity(secret, g);
  let better = 0;
  for (const word of vocabulary) {
    if (similarity(secret, word) > score) better += 1;
  }
  return better + 1;
}

module.exports = {
  similarity,
  buildRankMap,
  rankOutOfVocab,
};
