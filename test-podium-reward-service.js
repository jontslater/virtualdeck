#!/usr/bin/env node
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { createPodiumRewardService } = require('./lib/podium-reward-service');

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vd-podium-'));
const configPath = path.join(tmpDir, 'podium-config.json');

const calls = [];
function mockFetch(url, init) {
  calls.push({ url, init });
  if (url.includes('custom_rewards') && init.method === 'POST') {
    return Promise.resolve({
      ok: true,
      json: async () => ({
        data: [{ id: 'new-reward-id', title: 'First', cost: 500 }],
      }),
    });
  }
  if (url.includes('custom_rewards') && init.method === 'PATCH') {
    return Promise.resolve({ ok: true, json: async () => ({ data: [{}] }) });
  }
  if (url.includes('custom_rewards') && init.method === 'DELETE') {
    return Promise.resolve({ ok: true, json: async () => ({}) });
  }
  return Promise.resolve({ ok: false, status: 404, json: async () => ({}) });
}

const service = createPodiumRewardService({
  configPath,
  fetchFn: mockFetch,
  getHelix: async () => ({
    clientId: 'cid',
    token: 'tok',
    broadcasterId: '12345',
  }),
  validateScopes: async () => ['channel:manage:redemptions'],
  sayChat: async (text) => {
    calls.push({ chat: text });
  },
  triggerDeckLabel: (label) => {
    calls.push({ deck: label });
  },
});

(async () => {
  const noScopeService = createPodiumRewardService({
    configPath: path.join(tmpDir, 'podium-missing-scope.json'),
    fetchFn: mockFetch,
    getHelix: async () => ({ clientId: 'c', token: 't', broadcasterId: '1' }),
    validateScopes: async () => ['chat:read'],
  });
  const missing = await noScopeService.createRewardOnTwitch(noScopeService.loadConfig());

  assert.strictEqual(missing.ok, false);
  assert.strictEqual(missing.error, 'missing_scope');
  assert.ok(missing.missingScopes.includes('channel:manage:redemptions'));

  const created = await service.createRewardOnTwitch({
    spotCount: 3,
    cost: 250,
  });
  assert.strictEqual(created.ok, true);
  assert.strictEqual(created.config.rewardId, 'new-reward-id');

  const postCall = calls.find((c) => c.init && c.init.method === 'POST');
  assert.ok(postCall);
  const postBody = JSON.parse(postCall.init.body);
  assert.strictEqual(postBody.max_per_stream, 3);
  assert.strictEqual(postBody.max_per_user_per_stream, 1);

  const handled = await service.tryHandleRedemption({
    user_id: '99',
    user_login: 'winner1',
    display_name: 'Winner1',
    reward: { id: 'new-reward-id', title: 'First' },
  });
  assert.strictEqual(handled.handled, true);
  assert.strictEqual(handled.ok, true);
  assert.strictEqual(handled.config.winners.length, 1);

  const patchCalls = calls.filter((c) => c.init && c.init.method === 'PATCH');
  assert.ok(patchCalls.length >= 1);
  const patchBody = JSON.parse(patchCalls[patchCalls.length - 1].init.body);
  assert.strictEqual(patchBody.title, 'Second');

  const reset = await service.resetForNextStream();
  assert.strictEqual(reset.ok, true);
  assert.strictEqual(reset.config.winners.length, 0);
  assert.strictEqual(reset.config.currentSpotIndex, 0);

  console.log('✅ test-podium-reward-service.js passed');
})().catch((err) => {
  console.error(err);
  process.exit(1);
});