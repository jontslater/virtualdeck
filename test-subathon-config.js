#!/usr/bin/env node
const assert = require('assert');
const {
  migrateSubathonConfig,
  baseExtensionSecondsForEvent,
  resolveRemainingMs,
  applyMaxEndCap,
  formatDurationMs,
  getActiveMultiplier,
  tierKey,
} = require('./lib/subathon-config');

const cfg = migrateSubathonConfig({ remainingMs: 60000, timerState: 'paused' });
assert.strictEqual(cfg.remainingMs, 60000);
assert.strictEqual(cfg.subSecondsByTier.prime, 60);
assert.strictEqual(cfg.giftSubSecondsByTier['2000'], 120);

const running = migrateSubathonConfig({
  timerState: 'running',
  runAnchorMs: Date.now() - 5000,
  runAnchorRemainingMs: 60000,
});
assert.ok(resolveRemainingMs(running) <= 55000);

assert.strictEqual(tierKey({ is_prime: true }), 'prime');

const subSec = baseExtensionSecondsForEvent(
  'channel.subscribe',
  { tier: '1000', cumulative_months: 1 },
  cfg,
);
assert.strictEqual(subSec, 120);

const primeSub = baseExtensionSecondsForEvent(
  'channel.subscribe',
  { is_prime: true, cumulative_months: 1 },
  cfg,
);
assert.strictEqual(primeSub, 60);

const bitsLow = baseExtensionSecondsForEvent('channel.cheer', { bits: 50 }, cfg);
assert.strictEqual(bitsLow, 0);

const bitsMinCfg = migrateSubathonConfig({ bitsMinimumBits: 100 });
const bitsOk = baseExtensionSecondsForEvent('channel.cheer', { bits: 250 }, bitsMinCfg);
assert.strictEqual(bitsOk, 60);

const giftSec = baseExtensionSecondsForEvent(
  'channel.subscription.gift',
  { tier: '2000', total: 3 },
  cfg,
);
assert.strictEqual(giftSec, 360);

const multCfg = migrateSubathonConfig({ multiplier: 2, multiplierExpiresAtMs: Date.now() + 60000 });
assert.strictEqual(getActiveMultiplier(multCfg), 2);

const nowFixed = 1_700_000_000_000;
const cap = applyMaxEndCap(10000, 20000, nowFixed + 15000, nowFixed);
assert.strictEqual(cap.addedMs, 5000);

assert.strictEqual(formatDurationMs(3661000), '1:01:01');
assert.strictEqual(formatDurationMs(125000, 'hms'), '00:02:05');

console.log('✅ test-subathon-config.js passed');