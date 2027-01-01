#!/usr/bin/env node
const assert = require('assert');
const { buildCandidateSnippets, capCandidateSnippets } = require('./lib/promises-recap/candidates');

console.log('🧪 test-promises-recap-candidates.js\n');

const t0 = 1_000_000;
const chunks = [
  { t: t0, text: 'chat is popping off today', streamOffsetMs: 0 },
  { t: t0 + 5000, text: "I'll play Hades 2 next stream for sure", streamOffsetMs: 5000 },
  { t: t0 + 8000, text: 'anyway back to the boss', streamOffsetMs: 8000 },
  { t: t0 + 120_000, text: "don't let me forget to shout out Luna", streamOffsetMs: 120000 },
];

const snippets = buildCandidateSnippets(chunks, { contextMs: 20_000 });
assert.ok(snippets.length >= 2);
assert.ok(snippets[0].text.includes('Hades') || snippets.some((s) => s.line.includes('Hades')));

const huge = Array.from({ length: 200 }, (_, i) => ({
  t: t0 + i * 1000,
  text: `I'll do thing number ${i} next stream with extra context padding words`,
  streamOffsetMs: i * 1000,
}));
const capped = capCandidateSnippets(buildCandidateSnippets(huge), { maxTokens: 500 });
assert.ok(capped.snippets.length < huge.length);
assert.ok(capped.estimatedTokens <= 520);

console.log('✅ promises recap candidates OK\n');