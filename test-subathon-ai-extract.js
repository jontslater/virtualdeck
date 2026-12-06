#!/usr/bin/env node
const assert = require('assert');
const {
  parseSubathonExtractJson,
  previewFieldsToSubathonPatch,
  buildSubathonConfirmPreview,
} = require('./lib/subathon-ai-extract');

const parsed = parseSubathonExtractJson({
  startDurationHours: 6,
  newSubSeconds: { t1: 300, t2: 600, t3: 900, prime: 180 },
  bits: { perAmount: 100, seconds: 120, minimumBits: 50 },
  eventsEnabled: { sub: true, bits: true, follow: true },
  notes: ['Applied 5 min to tier 1 from image'],
});

assert.strictEqual(parsed.patch.subSecondsByTier['1000'], 300);
assert.strictEqual(parsed.patch.bitsPerChunk, 100);
assert.strictEqual(parsed.patch.secondsPerBitsChunk, 120);
assert.strictEqual(parsed.patch.bitsMinimumBits, 50);
assert.strictEqual(parsed.patch.eventsEnabled.follow, true);

const preview = buildSubathonConfirmPreview(parsed, {});
assert.ok(preview.fields.length > 10);
assert.strictEqual(preview.featureId, 'subathon');

const patch = previewFieldsToSubathonPatch(preview.fields);
assert.strictEqual(patch.subSecondsByTier['1000'], 300);
assert.strictEqual(patch.startDurationMs, 6 * 60 * 60 * 1000);

console.log('✅ test-subathon-ai-extract.js passed');