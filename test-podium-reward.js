#!/usr/bin/env node
const assert = require('assert');
const {
  migratePodiumConfig,
  defaultPodiumConfig,
  buildCreateRewardBody,
  buildRewardPatchAfterClaim,
  planPodiumRedemption,
  resetPodiumForNewStream,
  isPodiumRewardRedemption,
  missingPodiumManageScopes,
  createPodiumQueue,
  formatPodiumMessage,
} = require('./lib/podium-reward');

const baseConfig = migratePodiumConfig({
  ...defaultPodiumConfig(),
  rewardId: 'reward-abc',
  spotCount: 3,
});

assert.strictEqual(
  isPodiumRewardRedemption({ reward: { id: 'reward-abc', title: 'First' } }, baseConfig),
  true,
);
assert.strictEqual(
  isPodiumRewardRedemption({ reward: { id: 'other', title: 'First' } }, baseConfig),
  false,
);

const createBody = buildCreateRewardBody(baseConfig);
assert.strictEqual(createBody.title, 'First');
assert.strictEqual(createBody.is_max_per_user_per_stream_enabled, true);
assert.strictEqual(createBody.max_per_user_per_stream, 1);
assert.strictEqual(createBody.is_max_per_stream_enabled, true);
assert.strictEqual(createBody.max_per_stream, 3);

const plan1 = planPodiumRedemption(baseConfig, {
  user_id: '1',
  user_login: 'alice',
  display_name: 'Alice',
  reward: { id: 'reward-abc', title: 'First' },
});
assert.strictEqual(plan1.ok, true);
assert.strictEqual(plan1.spotIndex, 0);
assert.strictEqual(plan1.helixPatch.title, 'Second');
assert.match(plan1.chatMessage, /alice/i);
assert.strictEqual(plan1.nextConfig.currentSpotIndex, 1);
assert.strictEqual(plan1.nextConfig.winners.length, 1);

const plan2 = planPodiumRedemption(plan1.nextConfig, {
  user_id: '2',
  user_login: 'bob',
  reward: { id: 'reward-abc', title: 'Second' },
});
assert.strictEqual(plan2.ok, true);
assert.strictEqual(plan2.helixPatch.title, 'Third');

const plan3 = planPodiumRedemption(plan2.nextConfig, {
  user_id: '3',
  user_login: 'carl',
  reward: { id: 'reward-abc', title: 'Third' },
});
assert.strictEqual(plan3.ok, true);
assert.strictEqual(plan3.pauseAfter, true);
assert.strictEqual(plan3.helixPatch.is_paused, true);
assert.strictEqual(plan3.nextConfig.currentSpotIndex, 3);

const dup = planPodiumRedemption(plan1.nextConfig, {
  user_id: '1',
  user_login: 'alice',
  reward: { id: 'reward-abc' },
});
assert.strictEqual(dup.ok, false);
assert.strictEqual(dup.reason, 'duplicate_user');

const full = planPodiumRedemption(plan3.nextConfig, {
  user_id: '9',
  reward: { id: 'reward-abc' },
});
assert.strictEqual(full.ok, false);
assert.strictEqual(full.reason, 'podium_full');

const afterThird = buildRewardPatchAfterClaim(baseConfig, 2);
assert.deepStrictEqual(afterThird, { is_paused: true });

assert.strictEqual(
  formatPodiumMessage('{user} — {place} ({spot})', {
    user_login: 'dan',
    display_name: 'Dan',
    place: '2nd',
    spotTitle: 'Second',
  }),
  'dan — 2nd (Second)',
);

const reset = resetPodiumForNewStream(plan3.nextConfig);
assert.strictEqual(reset.currentSpotIndex, 0);
assert.strictEqual(reset.winners.length, 0);
assert.strictEqual(reset.claimedUserIds.length, 0);

assert.deepStrictEqual(missingPodiumManageScopes(['channel:manage:redemptions']), []);
assert.ok(missingPodiumManageScopes(['chat:read']).includes('channel:manage:redemptions'));

(async () => {
  let cfg = baseConfig;
  const order = [];
  const enqueue = createPodiumQueue();
  const users = ['u1', 'u2', 'u3', 'u4'];
  const jobs = users.map((uid) =>
    enqueue(async () => {
      await new Promise((r) => setImmediate(r));
      const plan = planPodiumRedemption(cfg, {
        user_id: uid,
        user_login: uid,
        reward: { id: 'reward-abc' },
      });
      if (plan.ok) {
        cfg = plan.nextConfig;
        order.push(uid);
      } else {
        order.push(`skip:${plan.reason}`);
      }
    }),
  );
  await Promise.all(jobs);
  assert.deepStrictEqual(order, ['u1', 'u2', 'u3', 'skip:podium_full']);
})().then(() => {
  console.log('✅ test-podium-reward.js passed');
});