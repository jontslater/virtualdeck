#!/usr/bin/env node
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const {
  fillRaidShoutoutTemplate,
  ShoutoutRateLimiter,
  RaidShoutoutSession,
  RaidShoutoutQueue,
  DEFAULT_TEMPLATE,
  GLOBAL_SHOUTOUT_COOLDOWN_MS,
} = require('./lib/raid-shoutout');
const { TWITCH_OAUTH_SCOPES, scopesIncludeRaidShoutout } = require('./lib/twitch-oauth-scopes');

assert.ok(TWITCH_OAUTH_SCOPES.includes('moderator:manage:shoutouts'));
assert.ok(TWITCH_OAUTH_SCOPES.includes('user:write:chat'));
assert.strictEqual(scopesIncludeRaidShoutout(TWITCH_OAUTH_SCOPES), true);
assert.strictEqual(scopesIncludeRaidShoutout(['chat:read']), false);

const filled = fillRaidShoutoutTemplate(DEFAULT_TEMPLATE, {
  raider: 'CoolStreamer',
  viewers: 99,
  game: 'Just Chatting',
  title: 'Late night hang',
});
assert.ok(filled.includes('CoolStreamer'));
assert.ok(filled.includes('99'));
assert.ok(filled.includes('Just Chatting'));
assert.ok(filled.includes('twitch.tv/CoolStreamer'));

let now = 1000000;
const limiter = new ShoutoutRateLimiter(() => now);
assert.strictEqual(limiter.canShoutoutTarget('foo').allowed, true);
limiter.recordShoutout('foo');
assert.strictEqual(limiter.canShoutoutTarget('bar').allowed, false);
assert.strictEqual(limiter.canShoutoutTarget('bar').reason, 'global_cooldown');
now += GLOBAL_SHOUTOUT_COOLDOWN_MS + 1;
assert.strictEqual(limiter.canShoutoutTarget('bar').allowed, true);
assert.strictEqual(limiter.canShoutoutTarget('foo').allowed, false);
assert.strictEqual(limiter.canShoutoutTarget('foo').reason, 'target_cooldown');

const session = new RaidShoutoutSession();
const a = session.addRaid({ login: 'first', displayName: 'First', viewers: 10 });
const b = session.addRaid({ login: 'second', displayName: 'Second', viewers: 20 });
assert.strictEqual(session.getNewestUnshouted().login, 'second');
session.markShoutedOut(b.id);
assert.strictEqual(session.getNewestUnshouted().login, 'first');
assert.strictEqual(session.unshoutedCount(), 1);

const executed = [];
const queue = new RaidShoutoutQueue({
  spacingMs: 5,
  nowFn: () => now,
  executeOne: async (item) => {
    executed.push(item.raid.login);
  },
});
queue.enqueueMany([
  { raid: { login: 'one' } },
  { raid: { login: 'two' } },
]);

setTimeout(() => {
  assert.deepStrictEqual(executed, ['one', 'two']);

  const html = fs.readFileSync(path.join(__dirname, 'public/index.html'), 'utf8');
  assert.ok(html.includes('data-type="raid-shoutout"'));
  assert.ok(html.includes('id="raid-shoutout-section"'));
  assert.ok(html.includes('raid-shoutout-ui.js'));

  const actions = require('./lib/deck-button-actions');
  assert.ok(actions.isDeckButtonActionType('raid-shoutout'));

  console.log('✅ test-raid-shoutout.js passed');
}, 40);