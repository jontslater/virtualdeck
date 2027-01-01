'use strict';

const { buildCandidateSnippets } = require('./candidates');
const { dedupeRecapItems, filterTrivialItems, normalizeCategory } = require('./parse-ai-json');
const { scorePromiseLine } = require('./heuristics');

function guessCategory(line) {
  const l = String(line || '').toLowerCase();
  if (/\bnext stream|next week|tomorrow\b/.test(l)) return 'next-stream plan';
  if (/\bshout\s*out|shoutout\b/.test(l)) return 'shoutout owed';
  if (/\bgiveaway|follower goal|sub goal|milestone\b/.test(l)) return 'giveaway or reward';
  if (/\bfix my|mic|camera|setup|obs\b/.test(l)) return 'fix or setup';
  if (/\bfollow[- ]?up|dm|get back to\b/.test(l)) return 'follow-up with a viewer';
  return 'other';
}

/**
 * Build recap without AI from transcript chunks or pre-built snippets.
 * @param {{ chunks?: import('./candidates').TranscriptChunk[], snippets?: object[] }} input
 */
function buildLocalRecap(input) {
  const snippets =
    input.snippets ||
    buildCandidateSnippets(input.chunks || [], {});
  const items = snippets.map((s, idx) => {
    const sc = scorePromiseLine(s.line);
    return {
      id: `local-${idx + 1}`,
      item: s.line.length > 160 ? `${s.line.slice(0, 157)}…` : s.line,
      category: normalizeCategory(guessCategory(s.line)),
      quote: s.line,
      streamOffsetMs: s.streamOffsetMs != null ? s.streamOffsetMs : null,
      confidence: sc.score,
      checked: false,
    };
  });
  return {
    source: 'local',
    items: filterTrivialItems(dedupeRecapItems(items)),
  };
}

module.exports = { buildLocalRecap, guessCategory };