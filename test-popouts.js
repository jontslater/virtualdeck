#!/usr/bin/env node
const assert = require('assert');
const fs = require('fs');
const path = require('path');

const {
  normalizePopoutsConfig,
  POPOUT_IDS,
  defaultPopoutsConfig,
} = require('./lib/popouts/definitions');
const { createTalkTimeTracker, rmsToActive } = require('./lib/popouts/mic-vad');
const { createStreamSessionTracker } = require('./lib/popouts/stream-session');

const cfg = normalizePopoutsConfig(null);
assert.strictEqual(cfg.entries.length, POPOUT_IDS.length);
assert.ok(cfg.entries.every((e) => typeof e.order === 'number'));
assert.strictEqual(cfg.dockCombined, true, 'default single pop-out box');
assert.ok(cfg.dockBounds.width > cfg.dockBounds.height, 'dock bounds landscape');
assert.strictEqual(cfg.dockPinnedOnTop, true);

const patched = normalizePopoutsConfig({
  entries: [{ id: 'chat', enabled: true, fontSize: 16 }],
});
const chat = patched.entries.find((e) => e.id === 'chat');
assert.strictEqual(chat.enabled, true);
assert.strictEqual(chat.fontSize, 16);
const buttons = patched.entries.find((e) => e.id === 'buttons');
assert.strictEqual(buttons.customization.showHotkeys, true);

const tracker = createTalkTimeTracker(60_000);
const now = Date.now();
for (let i = 0; i < 10; i++) {
  tracker.addSample(0.001, rmsToActive(0.001, 0.02), now + i * 1000);
}
assert.ok(tracker.talkPercent() < 20);
assert.ok(tracker.isBelowTalkThreshold(8));

const sess = createStreamSessionTracker();
sess.setStreamLive(true);
sess.recordEventSub('channel.follow');
sess.recordEventSub('channel.subscribe');
const snap = sess.snapshot();
assert.strictEqual(snap.followersThisStream, 1);
assert.strictEqual(snap.subsThisStream, 1);
assert.ok(snap.uptimeMs >= 0);

const main = fs.readFileSync(path.join(__dirname, 'main.js'), 'utf8');
assert.ok(main.includes('createPopoutManager'), 'main wires popout manager');
assert.ok(main.includes('createTrayManager'), 'main wires tray');
assert.ok(main.includes('closeToTray'), 'close-to-tray preference path');

const html = fs.readFileSync(path.join(__dirname, 'public/index.html'), 'utf8');
assert.ok(html.includes('popouts-manager-section'));
assert.ok(html.includes('close-to-tray-checkbox'));

const pre = fs.readFileSync(path.join(__dirname, 'preload.js'), 'utf8');
assert.ok(pre.includes('popoutsGetConfig'));

console.log('✅ test-popouts.js passed');