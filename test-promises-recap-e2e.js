#!/usr/bin/env node
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { buildCandidateSnippets } = require('./lib/promises-recap/candidates');
const { buildLocalRecap } = require('./lib/promises-recap/local-recap');
const { buildAiRecap } = require('./lib/promises-recap/ai-recap');
const { saveRecap } = require('./lib/promises-recap/storage');
const { ensurePromisesRecapDirs } = require('./lib/promises-recap/config');

console.log('🧪 test-promises-recap-e2e.js (transcript fixture)\n');

const fixturePath = path.join(__dirname, 'test-fixtures', 'promises-recap-transcript.json');
const fixture = JSON.parse(fs.readFileSync(fixturePath, 'utf8'));
const chunks = fixture.chunks;
const snippets = buildCandidateSnippets(chunks);
assert.ok(snippets.length >= 2, 'expected multiple promise snippets from fixture');

const local = buildLocalRecap({ snippets });
assert.ok(local.items.length >= 2);

(async () => {
  const noKey = await buildAiRecap({ snippets, configManager: { readConfig: () => ({}) } });
  assert.strictEqual(noKey.ok, false);
  assert.strictEqual(noKey.error, 'NO_API_KEY');
  assert.ok(local.items[0].item.length > 3);

  const userData = fs.mkdtempSync(path.join(os.tmpdir(), 'vd-pr-'));
  ensurePromisesRecapDirs(userData);
  const recap = saveRecap(userData, {
    sessionId: 'test',
    items: local.items,
    meta: { source: 'local', test: true },
  });
  assert.ok(fs.existsSync(path.join(userData, 'promises-recap', 'recaps', `${recap.id}.json`)));

  console.log('✅ promises recap e2e transcript path OK\n');
})().catch((err) => {
  console.error(err);
  process.exit(1);
});