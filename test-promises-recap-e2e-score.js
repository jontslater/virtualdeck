#!/usr/bin/env node
const assert = require('assert');
const { scorePromisesE2e } = require('./lib/promises-recap/e2e-score');
const groundTruth = require('./test-fixtures/promises-stream-monologue.json');

console.log('🧪 test-promises-recap-e2e-score.js\n');

const perfectChunks = groundTruth.segments
  .filter((s) => s.type === 'speech')
  .map((s, i) => ({ text: s.text, t: i }));
const perfectRecap = groundTruth.promises.map((p) => ({ item: p.phrase, quote: p.text || p.phrase }));
const score = scorePromisesE2e(groundTruth, perfectChunks, perfectRecap);
assert.strictEqual(score.promisesCaught, 8);
assert.strictEqual(score.decoyLeaks, 0);

console.log('✅ e2e scoring OK\n');