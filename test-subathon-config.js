#!/usr/bin/env node
const assert = require('assert');
const {
  migrateSubathonConfig,
  baseExtensionSecondsForEvent,
  resolveRemainingMs,
  applyMaxEndCap,
  formatDurationMs,
  getActiveMultiplier,
} = require('./lib/subathon-config');

const cfg = migrateSubathonConfig({ remainingMs: 60000, timerState: 'paused' });
assert.strictEqual(cfg.remainingMs, 60000);
assert.strictEqual(cfg.timerState, 'paused');
assert.strictEqual(cfg.subSecondsByTier['1000'], 120);

const running = migrateSubathonConfig({
  timerState: 'running',
  runAnchorMs: Date.now() - 5000,
  runAnchorRemainingMs: 60000,
});
assert.ok(resolveRemainingMs(running) <= 55000);

const subSec = baseExtensionSecondsForEvent(
  'channel.subscribe',
  { tier: '1000', cumulative_months: 1 },
  cfg,
);
assert.strictEqual(subSec, 120);

const bitsSec = baseExtensionSecondsForEvent('channel.cheer', { bits: 250 }, cfg);
assert.strictEqual(bitsSec, 60);

const giftSec = baseExtensionSecondsForEvent('channel.subscription.gift', { total: 5 }, cfg);
assert.strictEqual(giftSec, 300);

const multCfg = migrateSubathonConfig({ multiplier: 2, multiplierExpiresAtMs: Date.now() + 60000 });
assert.strictEqual(getActiveMultiplier(multCfg), 2);

const cap = applyMaxEndCap(10000, 20000, Date.now() + 15000);
assert.strictEqual(cap.addedMs, 5000);

assert.strictEqual(formatDurationMs(3661000), '1:01:01');
assert.strictEqual(formatDurationMs(125000), '2:05');

console.log('✅ test-subathon-config.js passed');