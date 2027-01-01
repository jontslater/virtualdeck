'use strict';

/**
 * Local phrase/intent heuristics for streamer promise-like utterances.
 * Tuned to avoid common false positives (BRB, in-game trash talk).
 */

const PROMISE_INTENT_PATTERNS = [
  /\b(?:i'?ll|i will|we'?ll|we will|gonna|going to)\b/i,
  /\b(?:next stream|next week|tomorrow|tonight after|end of stream)\b/i,
  /\b(?:remind me|don't let me forget|do not forget|don'?t forget)\b/i,
  /\b(?:promise|committed|commit to)\b/i,
  /\b(?:giveaway|sub goal|follower goal|milestone)\b/i,
  /\b(?:shout\s*out|shoutout)\b/i,
  /\b(?:need to fix|fix my|replace my)\b.*\b(?:mic|camera|audio|setup|obs)\b/i,
  /\b(?:follow[- ]?up with|get back to|dm)\b/i,
  /\b(?:charity )?subathon\b/i,
  /\bunderplayed\b/i,
  /\b(?:before )?friday\b/i,
  /\bshout out everyone\b/i,
];

const NEGATIVE_PATTERNS = [
  /\bi'?ll be right back\b/i,
  /\bbrb\b/i,
  /\bi will die\b/i,
  /\bi'?ll die\b/i,
  /\bi will fail\b/i,
  /\bwe will lose\b/i,
  /\bi'?m gonna die\b/i,
  /\bi will respawn\b/i,
  /\bgoing to die\b/i,
  /\bgoing to die to\b/i,
  /\bi'?ll be back in a (?:sec|second|minute)\b/i,
  /\bi promise that\b/i,
  /\b(?:i'?m |i am )?gonna grab water\b/i,
  /\bgrab water\b/i,
  /\b(?:gonna|going to) respawn\b/i,
];

function normalizeLine(text) {
  return String(text || '')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * @param {string} line
 * @returns {{ isCandidate: boolean, score: number, reasons: string[] }}
 */
function scorePromiseLine(line) {
  const text = normalizeLine(line);
  if (!text || text.length < 8) {
    return { isCandidate: false, score: 0, reasons: [] };
  }
  for (const neg of NEGATIVE_PATTERNS) {
    if (neg.test(text)) {
      return { isCandidate: false, score: 0, reasons: ['negative_pattern'] };
    }
  }
  const reasons = [];
  let hits = 0;
  for (const pat of PROMISE_INTENT_PATTERNS) {
    if (pat.test(text)) {
      hits += 1;
      reasons.push(String(pat));
    }
  }
  if (hits === 0) {
    return { isCandidate: false, score: 0, reasons: [] };
  }
  const score = Math.min(1, 0.35 + hits * 0.2 + Math.min(text.length, 120) / 400);
  return { isCandidate: true, score, reasons };
}

/**
 * @param {string} line
 * @returns {boolean}
 */
function isPromiseCandidateLine(line) {
  return scorePromiseLine(line).isCandidate;
}

module.exports = {
  PROMISE_INTENT_PATTERNS,
  NEGATIVE_PATTERNS,
  scorePromiseLine,
  isPromiseCandidateLine,
  normalizeLine,
};