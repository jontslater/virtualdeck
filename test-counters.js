#!/usr/bin/env node
const assert = require('assert');
const {
  normalizeCountersData,
  fillCounterMessageTemplate,
  handleCounterChatMessage,
  incrementCounter,
  setCounterCount,
  parseCounterModSubcommand,
  parseCounterChatParts,
} = require('./lib/counters');
const { isCounterRewardRedemption } = require('./lib/counter-reward');

const base = normalizeCountersData({
  counters: [
    {
      id: 'c1',
      name: 'Scream',
      command: 'scream',
      messageTemplate: '{streamer} scream count {count} by {user}',
      enabled: true,
      count: 2,
    },
  ],
});

assert.strictEqual(
  fillCounterMessageTemplate('{counter}: {count}', { count: 5, streamer: 'Jon', user: 'A', counter: 'Scream' }),
  'Scream: 5',
);

const inc = incrementCounter(base, 'c1', {
  nowMs: 1_000_000,
  userKey: 'viewer1',
  userDisplay: 'Viewer1',
  streamer: 'Jon',
});
assert.strictEqual(inc.ok, true);
assert.strictEqual(inc.counter.count, 3);
assert.ok(inc.message.includes('3'));

const data2 = normalizeCountersData({
  counters: [{ id: 'c1', name: 'Scream', command: 'scream', count: 5, enabled: true, messageTemplate: 'ok' }],
});
setCounterCount(data2, 'c1', 0);
assert.strictEqual(data2.counters[0].count, 0);

const modReset = handleCounterChatMessage(data2, '!scream reset', {
  isAuthorized: true,
  userKey: 'mod1',
  userDisplay: 'Mod',
  streamer: 'Jon',
  nowMs: 2_000_000,
});
assert.strictEqual(modReset.handled, true);
assert.strictEqual(modReset.action, 'reset');
assert.strictEqual(modReset.counter.count, 0);

const modSet = handleCounterChatMessage(data2, '!scream set 7', {
  isAuthorized: true,
  userKey: 'mod1',
  userDisplay: 'Mod',
  streamer: 'Jon',
  nowMs: 2_000_000,
});
assert.strictEqual(modSet.handled, true);
assert.strictEqual(modSet.counter.count, 7);

const modDec = handleCounterChatMessage(data2, '!scream -1', {
  isAuthorized: true,
  userKey: 'mod1',
  userDisplay: 'Mod',
  streamer: 'Jon',
  nowMs: 2_000_000,
});
assert.strictEqual(modDec.counter.count, 6);

const viewerDenied = handleCounterChatMessage(data2, '!scream reset', {
  isAuthorized: false,
  userKey: 'v1',
  userDisplay: 'V',
  streamer: 'Jon',
  nowMs: 2_000_000,
});
assert.strictEqual(viewerDenied.reason, 'not_authorized');

const persisted = JSON.parse(JSON.stringify(data2));
const reload = normalizeCountersData(persisted);
assert.strictEqual(reload.counters[0].count, 6);

assert.strictEqual(parseCounterModSubcommand(parseCounterChatParts('!scream set 3')).type, 'set');
assert.strictEqual(
  isCounterRewardRedemption({ reward: { id: 'r1', title: 'Scream' } }, { rewardId: 'r1', enabled: true }),
  true,
);

console.log('✅ test-counters.js passed');