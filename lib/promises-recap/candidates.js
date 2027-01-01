'use strict';

const { isPromiseCandidateLine, normalizeLine, scorePromiseLine } = require('./heuristics');

const DEFAULT_CONTEXT_MS = 20_000;

/**
 * @typedef {{ t: number, text: string, streamOffsetMs?: number }} TranscriptChunk
 */

/**
 * @param {TranscriptChunk[]} chunks chronological
 * @param {{ contextMs?: number }} opts
 * @returns {Array<{ centerT: number, streamOffsetMs: number|null, text: string, score: number, line: string }>}
 */
function buildCandidateSnippets(chunks, opts = {}) {
  const contextMs = Number(opts.contextMs) || DEFAULT_CONTEXT_MS;
  const sorted = [...(chunks || [])].sort((a, b) => a.t - b.t);
  const flagged = [];
  for (const ch of sorted) {
    const line = normalizeLine(ch.text);
    if (!isPromiseCandidateLine(line)) continue;
    const score = scorePromiseLine(line).score;
    flagged.push({
      t: ch.t,
      streamOffsetMs: ch.streamOffsetMs != null ? ch.streamOffsetMs : null,
      line,
      score,
    });
  }
  const half = contextMs / 2;
  const out = [];
  const seen = new Set();
  for (const f of flagged) {
    const windowStart = f.t - half;
    const windowEnd = f.t + half;
    const inWindow = sorted.filter((c) => c.t >= windowStart && c.t <= windowEnd);
    const text = inWindow
      .map((c) => normalizeLine(c.text))
      .filter(Boolean)
      .join('\n');
    const key = `${f.line}::${Math.floor(f.t / 5000)}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({
      centerT: f.t,
      streamOffsetMs: f.streamOffsetMs,
      text: text || f.line,
      score: f.score,
      line: f.line,
    });
  }
  out.sort((a, b) => b.score - a.score);
  return out;
}

/** Rough token estimate (~4 chars) for cap budgeting */
function estimateTokens(str) {
  return Math.ceil(String(str || '').length / 4);
}

/**
 * @param {ReturnType<typeof buildCandidateSnippets>} snippets
 * @param {{ maxTokens?: number }} opts
 */
function capCandidateSnippets(snippets, opts = {}) {
  const maxTokens = Number(opts.maxTokens) || 8000;
  const kept = [];
  let used = 0;
  const headerReserve = 400;
  for (const s of snippets || []) {
    const tokens = estimateTokens(s.text);
    if (used + tokens + headerReserve > maxTokens) break;
    kept.push(s);
    used += tokens;
  }
  return { snippets: kept, estimatedTokens: used + headerReserve };
}

module.exports = {
  DEFAULT_CONTEXT_MS,
  buildCandidateSnippets,
  capCandidateSnippets,
  estimateTokens,
};