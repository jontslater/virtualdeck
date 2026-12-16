'use strict';

/**
 * Optional live smoke: connect read-only to a public TikTok LIVE username.
 * Skips unless VD_TIKTOK_SMOKE_USER is set. Uses mocked Euler token by default
 * unless VD_CHAT_GAMES_API_BASE points at a real token endpoint.
 */

const assert = require('assert');
const { createTikTokLiveSession } = require('./lib/chat-games/tiktok-connection');

const uniqueId = String(process.env.VD_TIKTOK_SMOKE_USER || '').trim().replace(/^@/, '');

async function main() {
  if (!uniqueId) {
    console.log('test-chat-games-tiktok-smoke: skip (set VD_TIKTOK_SMOKE_USER to run)');
    return;
  }

  const apiBaseUrl = process.env.VD_CHAT_GAMES_API_BASE || 'https://virtualdeck.app';
  console.log(`test-chat-games-tiktok-smoke: connecting to @${uniqueId} via ${apiBaseUrl}`);

  const session = createTikTokLiveSession({});
  let sawState = false;
  session.on('state', (s) => {
    sawState = true;
    console.log('  state:', s.status, s.error || '');
  });

  const result = await session.connect(uniqueId, { apiBaseUrl });
  // Without Euler env on the site, expect a clear error — not a hang.
  assert.ok(sawState, 'should emit connection state');
  if (!result.success) {
    assert.ok(session.getState().error, 'failed connect must expose error state');
    console.log('test-chat-games-tiktok-smoke: expected failure with clear error (ok for CI without keys)');
  } else {
    await new Promise((r) => setTimeout(r, 4000));
    assert.strictEqual(session.getState().status, 'connected');
    console.log('test-chat-games-tiktok-smoke: connected');
  }
  await session.disconnect();
  console.log('test-chat-games-tiktok-smoke: done');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
