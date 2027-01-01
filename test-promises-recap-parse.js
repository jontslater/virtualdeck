#!/usr/bin/env node
const assert = require('assert');
const { parseRecapAiJson, dedupeRecapItems, filterTrivialItems } = require('./lib/promises-recap/parse-ai-json');
const { buildLocalRecap } = require('./lib/promises-recap/local-recap');

console.log('🧪 test-promises-recap-parse.js\n');

const good = parseRecapAiJson({
  items: [
    {
      item: 'Play Hades 2 next stream',
      category: 'next-stream plan',
      quote: "I'll play Hades 2 next stream",
      streamOffsetMs: 5000,
      confidence: 0.9,
    },
    {
      item: 'Play Hades 2 next stream',
      category: 'next-stream plan',
      quote: 'duplicate',
      confidence: 0.8,
    },
  ],
});
assert.strictEqual(good.ok, true);
assert.strictEqual(dedupeRecapItems(good.items).length, 1);

const bad = parseRecapAiJson({ notItems: [] });
assert.strictEqual(bad.ok, false);

const local = buildLocalRecap({
  chunks: [{ t: 1, text: "I'll run a giveaway at 50 subs", streamOffsetMs: 1000 }],
});
assert.ok(local.items.length >= 1);
assert.ok(filterTrivialItems([{ item: 'ok' }]).length === 0);

console.log('✅ promises recap parse / local fallback OK\n');