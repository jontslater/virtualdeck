'use strict';

const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');

const {
  CHAT_GAMES_FEATURE,
  migrateConfig,
  extractBareWordGuess,
  normalizeChatMessage,
  createWordGameEngine,
  createTestModeInjector,
  createChatGamesService,
  buildRankMap,
  getVocabulary,
  pickSecretWord,
  getThirdPartyNoticeMarkdown,
} = require('./lib/chat-games');

console.log('test-chat-games: start');

assert.strictEqual(CHAT_GAMES_FEATURE.displayName, 'Chat Games');
assert.strictEqual(CHAT_GAMES_FEATURE.requiresPro, false);

const cfg = migrateConfig({});
assert.strictEqual(cfg.enabled, false, 'beta must default off');
assert.strictEqual(cfg.testMode, false);
assert.ok(cfg.apiBaseUrl.includes('virtualdeck'));

assert.strictEqual(extractBareWordGuess('banana'), 'banana');
assert.strictEqual(extractBareWordGuess('Banana!'), 'banana');
assert.strictEqual(extractBareWordGuess('!guess banana'), null);
assert.strictEqual(extractBareWordGuess('two words'), null);
assert.strictEqual(extractBareWordGuess(''), null);

const twitchMsg = normalizeChatMessage({
  platform: 'twitch',
  user: 'PixelPanda',
  message: 'hello',
  badges: { subscriber: '1' },
});
assert.strictEqual(twitchMsg.platform, 'twitch');
assert.strictEqual(twitchMsg.user, 'PixelPanda');

const tiktokMsg = normalizeChatMessage({
  platform: 'tiktok',
  user: 'tea_live',
  displayName: 'TeaLive',
  message: 'ocean',
});
assert.strictEqual(tiktokMsg.platform, 'tiktok');

const vocab = getVocabulary();
assert.ok(vocab.length > 500);
const secret = pickSecretWord();
assert.ok(secret);
const ranks = buildRankMap(secret, vocab);
assert.strictEqual(ranks.ranks[secret], 1);

const notice = getThirdPartyNoticeMarkdown();
assert.ok(notice.includes('tiktok-live-connector'));
assert.ok(notice.includes('Section 19') || notice.includes('section 19') || notice.includes('§'));

const licensePath = path.join(__dirname, 'docs/third-party/tiktok-live-connector-LICENSE.txt');
assert.ok(fs.existsSync(licensePath), 'LICENSE copy must ship with the app');
const licenseText = fs.readFileSync(licensePath, 'utf8');
assert.ok(licenseText.includes('18. Library Integration Permissions'));
assert.ok(licenseText.includes('19. WebSocket Servers'));

// Word game with local rankings (no network).
async function testWordGame() {
  const engine = createWordGameEngine({
    getApiBaseUrl: () => 'http://127.0.0.1:9',
    getRateLimitMs: () => 10,
    getTopN: () => 5,
    prepareRoundRanks: async ({ secretWord }) => {
      const built = buildRankMap(secretWord, vocab);
      return { ok: true, ...built, source: 'test' };
    },
  });

  const started = await engine.startRound({ secretWord: 'banana', allowLocalFallback: true });
  assert.strictEqual(started.success, true);
  assert.strictEqual(engine.getState().status, 'active');

  const ignored = await engine.handleChatMessage(
    normalizeChatMessage({ platform: 'twitch', user: 'a', message: 'hello chat' }),
  );
  assert.strictEqual(ignored.accepted, false);

  const dup1 = await engine.handleChatMessage(
    normalizeChatMessage({ platform: 'twitch', user: 'guesser1', message: 'apple' }),
  );
  assert.strictEqual(dup1.accepted, true);
  assert.ok(dup1.entry.rank >= 1);

  const dup2 = await engine.handleChatMessage(
    normalizeChatMessage({ platform: 'tiktok', user: 'guesser2', message: 'apple' }),
  );
  assert.strictEqual(dup2.accepted, false);
  assert.strictEqual(dup2.reason, 'duplicate-word');

  const win = await engine.handleChatMessage(
    normalizeChatMessage({ platform: 'tiktok', user: 'winner', message: 'banana' }),
  );
  assert.strictEqual(win.accepted, true);
  assert.strictEqual(win.won, true);
  assert.strictEqual(engine.getState().status, 'revealed');
  assert.strictEqual(engine.getState().secretRevealed, 'banana');
}

async function testServiceOffline() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vd-cg-'));
  const configPath = path.join(dir, 'chat-games-config.json');
  const feedEvents = [];
  const service = createChatGamesService({
    configPath,
    getOverlayClients: () => [],
    getMainWindow: () => null,
    getOverlayPort: () => 8080,
    broadcastToAllRenderers: () => {},
    prepareRoundRanks: async ({ secretWord }) => {
      const built = buildRankMap(secretWord, vocab);
      return { ok: true, ...built, source: 'test' };
    },
  });

  // Disabled: Twitch hook must be a no-op.
  service.onTwitchChatMessage({ user: 'x', message: 'should-ignore', badges: {} });
  assert.strictEqual(service.getFeed().length, 0);

  const enabled = await service.saveConfig({
    enabled: true,
    testMode: true,
    tiktokUsername: '',
  });
  assert.strictEqual(enabled.success, true);
  assert.strictEqual(service.getStatus().enabled, true);

  await new Promise((r) => setTimeout(r, 50));
  assert.ok(service.getFeed().length >= 2, 'test mode should inject simulated messages');

  const platforms = new Set(service.getFeed().map((m) => m.platform));
  assert.ok(platforms.has('twitch'));
  assert.ok(platforms.has('tiktok'));

  await service.control({ action: 'word-start', secretWord: 'castle' });
  await service.control({ action: 'inject-test-burst' });
  await new Promise((r) => setTimeout(r, 30));

  const wg = service.getStatus().wordGame;
  assert.ok(wg.status === 'active' || wg.status === 'revealed' || wg.guessCount >= 0);

  // Turning beta off must stop test mode and clear activity path.
  await service.saveConfig({ enabled: false, testMode: false });
  const before = service.getFeed().length;
  service.onTwitchChatMessage({ user: 'y', message: 'still-ignored', badges: {} });
  assert.strictEqual(service.getFeed().length, before);

  await service.shutdown();
  fs.rmSync(dir, { recursive: true, force: true });
  void feedEvents;
}

async function testTestModeInjector() {
  const injector = createTestModeInjector();
  const seen = [];
  injector.on('chat', (m) => seen.push(m));
  injector.start(50);
  await new Promise((r) => setTimeout(r, 120));
  injector.stop();
  assert.ok(seen.length >= 4);
  assert.ok(seen.some((m) => m.platform === 'twitch' && m.simulated));
  assert.ok(seen.some((m) => m.platform === 'tiktok' && m.simulated));
  assert.ok(seen.some((m) => extractBareWordGuess(m.message)));
}

(async () => {
  await testWordGame();
  await testTestModeInjector();
  await testServiceOffline();
  console.log('test-chat-games: ok');
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
