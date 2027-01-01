'use strict';

const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');

const {
  CHAT_GAMES_FEATURE,
  migrateConfig,
  extractBareWordGuess,
  extractJoinCommand,
  normalizeChatMessage,
  makeUserKey,
  createWordGameEngine,
  createTestModeInjector,
  createChatGamesService,
  createLeaderboardStore,
  createYouTubeLiveSession,
  extractVideoId,
  friendlyYouTubeError,
  friendlyTikTokError,
  FRIENDLY_TIKTOK_NOT_FOUND,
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
assert.strictEqual(cfg.wordGame.roundDurationSec, 180);
assert.strictEqual(cfg.platforms.youtube, true);

assert.strictEqual(extractBareWordGuess('banana'), 'banana');
assert.strictEqual(extractBareWordGuess('Banana!'), 'banana');
assert.strictEqual(extractBareWordGuess('!guess banana'), null);
assert.strictEqual(extractBareWordGuess('!join'), null);
assert.strictEqual(extractBareWordGuess('two words'), null);
assert.ok(extractJoinCommand('!join'));
assert.strictEqual(extractJoinCommand('!join red').arg, 'red');
assert.strictEqual(extractJoinCommand('hello'), null);

assert.strictEqual(makeUserKey('YouTube', 'UC123'), 'youtube:uc123');

const twitchMsg = normalizeChatMessage({
  platform: 'twitch',
  user: 'PixelPanda',
  message: 'hello',
  badges: { subscriber: '1' },
});
assert.strictEqual(twitchMsg.platform, 'twitch');
assert.strictEqual(twitchMsg.userKey, 'twitch:pixelpanda');

const ytMsg = normalizeChatMessage({
  platform: 'youtube',
  user: 'UCabc',
  displayName: 'StreamKiwi',
  message: 'ocean',
  superChat: { amountMicros: 5000000, currency: 'USD' },
});
assert.strictEqual(ytMsg.platform, 'youtube');
assert.strictEqual(ytMsg.gift.type, 'superchat');
assert.strictEqual(ytMsg.gift.amount, 5);

assert.strictEqual(extractVideoId('https://www.youtube.com/watch?v=dQw4w9WgXcQ'), 'dQw4w9WgXcQ');
assert.strictEqual(extractVideoId('dQw4w9WgXcQ'), 'dQw4w9WgXcQ');
assert.ok(friendlyYouTubeError('quotaExceeded daily Limit').toLowerCase().includes('quota'));

assert.strictEqual(
  friendlyTikTokError('Error 19881007 user_not_found: long Euler Stream Business plan dump…'),
  FRIENDLY_TIKTOK_NOT_FOUND,
);

const vocab = getVocabulary();
assert.ok(vocab.length > 500);
const secret = pickSecretWord();
assert.ok(secret);
const ranks = buildRankMap(secret, vocab);
assert.strictEqual(ranks.ranks[secret], 1);

const notice = getThirdPartyNoticeMarkdown();
assert.ok(notice.includes('tiktok-live-connector'));

const licensePath = path.join(__dirname, 'docs/third-party/tiktok-live-connector-LICENSE.txt');
assert.ok(fs.existsSync(licensePath), 'LICENSE copy must ship with the app');

async function testWordGame() {
  const engine = createWordGameEngine({
    getApiBaseUrl: () => 'http://127.0.0.1:9',
    getRateLimitMs: () => 10,
    getTopN: () => 5,
    getRoundDurationSec: () => 180,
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

  const win = await engine.handleChatMessage(
    normalizeChatMessage({ platform: 'youtube', user: 'UCwinner', displayName: 'YTChamp', message: 'banana' }),
  );
  assert.strictEqual(win.accepted, true);
  assert.strictEqual(win.won, true);
  assert.strictEqual(engine.getState().winner.platform, 'youtube');
  assert.strictEqual(engine.getState().timerRunning, false);
  engine._clearTimer();
}

async function testLeaderboard() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vd-cg-lb-'));
  const file = path.join(dir, 'lb.json');
  const board = createLeaderboardStore(file);
  board.recordWin({ platform: 'youtube', user: 'UCabc', displayName: 'StreamKiwi' });
  board.recordWin({ platform: 'youtube', user: 'ucabc', displayName: 'StreamKiwi' });
  const top = board.getTop();
  assert.strictEqual(top[0].platform, 'youtube');
  assert.strictEqual(top[0].wins, 2);
  board.reset();
  fs.rmSync(dir, { recursive: true, force: true });
}

async function testYouTubeMocked() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vd-yt-'));
  const tokenPath = path.join(dir, 'yt.json');
  const calls = [];
  const fetchImpl = async (url, opts = {}) => {
    calls.push({ url: String(url), opts });
    const u = String(url);
    if (u.includes('/liveBroadcasts')) {
      return {
        ok: true,
        json: async () => ({
          items: [
            {
              id: 'bcast1',
              snippet: { title: 'Test Stream', liveChatId: 'CHAT123' },
            },
          ],
        }),
      };
    }
    if (u.includes('/videos')) {
      return {
        ok: true,
        json: async () => ({
          items: [
            {
              id: 'dQw4w9WgXcQ',
              snippet: { title: 'Pastable Live' },
              liveStreamingDetails: { activeLiveChatId: 'CHAT_FROM_VIDEO' },
            },
          ],
        }),
      };
    }
    if (u.includes('/liveChat/messages')) {
      return {
        ok: true,
        json: async () => ({
          pollingIntervalMillis: 5000,
          nextPageToken: 'NEXT',
          items: [
            {
              id: 'm1',
              snippet: {
                type: 'textMessageEvent',
                publishedAt: new Date().toISOString(),
                textMessageDetails: { messageText: 'mango' },
              },
              authorDetails: {
                channelId: 'UCviewer1',
                displayName: 'ViewerOne',
              },
            },
            {
              id: 'm2',
              snippet: {
                type: 'superChatEvent',
                publishedAt: new Date().toISOString(),
                superChatDetails: {
                  amountMicros: '1000000',
                  currency: 'USD',
                  userComment: 'banana',
                },
              },
              authorDetails: {
                channelId: 'UCdonor',
                displayName: 'Donor',
              },
            },
          ],
        }),
      };
    }
    if (u.includes('oauth2.googleapis.com/token')) {
      return {
        ok: true,
        json: async () => ({
          access_token: 'ya29.test',
          expires_in: 3600,
          refresh_token: '1//refresh',
        }),
      };
    }
    return { ok: false, status: 404, json: async () => ({ error: { message: 'not mocked' } }) };
  };

  const session = createYouTubeLiveSession({ tokenPath, fetchImpl });
  session._store.save({
    clientId: 'client.apps.googleusercontent.com',
    clientSecret: 'secret',
    refreshToken: '1//refresh',
    accessToken: 'ya29.test',
    expiresAt: Date.now() + 3600_000,
  });

  const onDisk = JSON.parse(fs.readFileSync(tokenPath, 'utf8'));
  assert.ok(onDisk.clientSecret_secret, 'client secret should be encrypted on disk');
  assert.ok(onDisk.refreshToken_secret, 'refresh token should be encrypted on disk');
  assert.strictEqual(onDisk.clientSecret, undefined);
  assert.strictEqual(onDisk.refreshToken, undefined);
  assert.strictEqual(session._store.load().clientSecret, 'secret');
  assert.strictEqual(session._store.load().refreshToken, '1//refresh');

  const chats = [];
  session.on('chat', (m) => chats.push(m));

  const connected = await session.connect({});
  assert.strictEqual(connected.success, true);
  assert.strictEqual(session.getState().liveChatId, 'CHAT123');

  // Wait for first scheduled poll (250ms) + mock fetch
  await new Promise((r) => setTimeout(r, 450));
  assert.ok(chats.length >= 1, `should emit YouTube chat from mock (got ${chats.length}, calls=${calls.length})`);
  assert.ok(chats.some((m) => m.platform === 'youtube' && m.message === 'mango'));
  assert.ok(chats.some((m) => m.gift && m.gift.type === 'superchat'));

  const byVideo = await session.connect({ videoUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ' });
  assert.strictEqual(byVideo.success, true);
  assert.strictEqual(session.getState().liveChatId, 'CHAT_FROM_VIDEO');

  await session.disconnect();
  fs.rmSync(dir, { recursive: true, force: true });
}

async function testThreePlatformUnified() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vd-cg-3p-'));
  const configPath = path.join(dir, 'chat-games-config.json');
  const service = createChatGamesService({
    configPath,
    youtubeTokenPath: path.join(dir, 'yt.json'),
    getOverlayClients: () => [],
    getMainWindow: () => null,
    getOverlayPort: () => 8080,
    broadcastToAllRenderers: () => {},
    getTwitchConnected: () => ({ connected: true, status: 'connected', channel: 'demo' }),
    prepareRoundRanks: async ({ secretWord }) => {
      const built = buildRankMap(secretWord, vocab);
      return { ok: true, ...built, source: 'test' };
    },
  });

  await service.saveConfig({ enabled: true, testMode: true, tiktokUsername: '' });
  await new Promise((r) => setTimeout(r, 40));
  const platforms = new Set(service.getFeed().map((m) => m.platform));
  assert.ok(platforms.has('twitch'));
  assert.ok(platforms.has('tiktok'));
  assert.ok(platforms.has('youtube'), 'test mode should inject YouTube');

  const status = service.getStatus();
  assert.ok(status.platforms.twitch);
  assert.ok(status.platforms.tiktok);
  assert.ok(status.platforms.youtube);
  assert.strictEqual(status.platforms.twitch.status, 'connected');

  await service.control({ action: 'word-end' });
  await service.control({ action: 'word-start', secretWord: 'banana' });
  await service._ingestChat(
    normalizeChatMessage({ platform: 'youtube', user: 'UCwin', displayName: 'YTWin', message: 'banana' }),
  );
  const after = service.getStatus();
  assert.ok(after.wordGame.winner);
  assert.strictEqual(after.wordGame.winner.platform, 'youtube');
  assert.ok(after.leaderboard.top.some((r) => r.platform === 'youtube'));

  // !join is optional and should not count as a guess
  await service.control({ action: 'word-end' });
  await service.control({ action: 'word-start', secretWord: 'castle' });
  await service._ingestChat(
    normalizeChatMessage({ platform: 'twitch', user: 'joiner', message: '!join' }),
  );
  assert.ok(service._joinRoster.has('twitch:joiner'));
  assert.strictEqual(service.getStatus().wordGame.guessCount, 0);

  await service.shutdown();
  fs.rmSync(dir, { recursive: true, force: true });
}

async function testTestModeInjector() {
  const injector = createTestModeInjector();
  const seen = [];
  injector.on('chat', (m) => seen.push(m));
  injector.start(50);
  await new Promise((r) => setTimeout(r, 120));
  injector.stop();
  assert.ok(seen.some((m) => m.platform === 'youtube' && m.simulated));
  assert.ok(seen.some((m) => extractBareWordGuess(m.message)));
}

async function testOverlayAssets() {
  const root = __dirname;
  assert.ok(fs.existsSync(path.join(root, 'overlays/leaderboardOverlay/index.html')));
  const panel = fs.readFileSync(path.join(root, 'public/index.html'), 'utf8');
  assert.ok(panel.includes('cg-yt-oauth-btn'));
  assert.ok(panel.includes('cg-dot-youtube'));
  assert.ok(fs.existsSync(path.join(root, 'docs/YOUTUBE_CHAT_SETUP.md')));
  assert.ok(fs.existsSync(path.join(root, 'docs/VEEDRIES_UPDATES.md')));
  assert.ok(fs.existsSync(path.join(root, '.github/workflows/release-veedries.yml')));
}

(async () => {
  await testWordGame();
  await testLeaderboard();
  await testYouTubeMocked();
  await testTestModeInjector();
  await testThreePlatformUnified();
  await testOverlayAssets();
  console.log('test-chat-games: ok');
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
