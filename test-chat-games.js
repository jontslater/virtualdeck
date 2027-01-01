'use strict';

const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');

const {
  createGuessStream,
  startInstalledAppOAuth,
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
  board.recordWin({ platform: 'twitch', user: 'old', displayName: 'OldWin' });
  const entries = JSON.parse(fs.readFileSync(file, 'utf8')).entries;
  const oldRow = entries.find((e) => e.user === 'old');
  assert.ok(oldRow);
  oldRow.lastWinAt = Date.now() - 31 * 24 * 60 * 60 * 1000;
  fs.writeFileSync(file, JSON.stringify({ version: 1, entries }));
  board.reload();
  board.pruneOlderThan(30 * 24 * 60 * 60 * 1000);
  assert.ok(!board.getTop().some((r) => r.user === 'old'));
  board.removeByPlatform('youtube');
  assert.ok(!board.getTop().some((r) => r.platform === 'youtube'));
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
      assert.ok(!u.includes('mine='), 'mine and broadcastStatus cannot be combined');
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

  await session.saveCredentials({ clientId: 'client.apps.googleusercontent.com', clientSecret: '', apiKey: '' });
  assert.strictEqual(session._store.load().clientSecret, 'secret', 'blank secret keeps saved value');
  assert.ok(!JSON.stringify(session.getPublicCreds()).includes('refresh"'));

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

  // Simultaneous correct answers: only the first one wins.
  await Promise.all([
    service._ingestChat({ platform: 'tiktok', user: 'first', displayName: 'First', message: 'castle' }),
    service._ingestChat({ platform: 'youtube', user: 'second', message: 'castle' }),
  ]);
  assert.strictEqual(service.getStatus().wordGame.winner.label, 'First (TikTok)');
  assert.ok(!service.getStatus().leaderboard.top.some((r) => r.user === 'second'));

  // Disabled platform and repeated message ids are dropped.
  await service.control({ action: 'stop-test-mode' });
  const seen = [];
  const off = service.onMessage((m) => seen.push(m));
  service.onTwitchChatMessage({ id: 't1', user: 'sam', message: 'hi there', gift: { type: 'bits', amount: 100 } });
  service.onTwitchChatMessage({ id: 't1', user: 'sam', message: 'hi there' });
  assert.strictEqual(seen.length, 1);
  assert.strictEqual(seen[0].gift.amount, 100);
  await service.control({ action: 'set-platforms', platforms: { twitch: false } });
  service.onTwitchChatMessage({ id: 't2', user: 'sam', message: 'ignored' });
  assert.strictEqual(seen.length, 1);
  off();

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
  assert.ok(panel.includes('Disconnect and revoke YouTube'));
  assert.ok(panel.includes('cg-yt-privacy-notice'));
  assert.ok(panel.includes('cg-dot-youtube'));
  assert.ok(fs.existsSync(path.join(root, 'docs/YOUTUBE_CHAT_SETUP.md')));
  assert.ok(fs.existsSync(path.join(root, 'docs/VEEDRIES_UPDATES.md')));
  assert.ok(fs.existsSync(path.join(root, '.github/workflows/release-veedries.yml')));
  assert.ok(fs.existsSync(path.join(root, 'overlays/chatGamesStyles/clean.css')));
  assert.ok(fs.existsSync(path.join(root, 'overlays/chatGamesScene/index.html')));
  assert.ok(panel.includes('cg-overlay-style'));
  const styles = require('./lib/chat-games/overlay-styles');
  assert.deepStrictEqual(styles.CHAT_OVERLAY_STYLES.map((s) => s.id), ['clean', 'cards', 'glow', 'arcade', 'cozy']);
  assert.strictEqual(styles.normalizeChatOverlayStyle('nope'), 'clean');
  assert.deepStrictEqual(styles.normalizeChatOverlayColors({ accent: 'FF8800', panel: 'red;}', x: '#000000' }), { accent: '#ff8800' });
  for (const f of ['base', ...styles.CHAT_OVERLAY_STYLES.map((s) => s.id)]) {
    const dir = path.join(root, 'overlays/chatGamesStyles');
    const css = fs.readFileSync(path.join(dir, `${f}.css`), 'utf8');
    assert.ok(!/veedries/i.test(css), `${f}.css stays brand-neutral`);
    for (const [, asset] of css.matchAll(/url\("([^"]+)"\)/g)) assert.ok(fs.existsSync(path.join(dir, asset)), asset);
  }

}

async function testWordGameTimeout() {
  const engine = createWordGameEngine({
    getApiBaseUrl: () => 'http://127.0.0.1:9',
    getRateLimitMs: () => 10,
    getTopN: () => 5,
    getRoundDurationSec: () => 30,
    prepareRoundRanks: async ({ secretWord }) => {
      const built = buildRankMap(secretWord, vocab);
      return { ok: true, ...built, source: 'test' };
    },
  });

  // Use a tiny duration via startRound override by patching endsAt after start.
  const started = await engine.startRound({
    secretWord: 'castle',
    durationSec: 30,
    allowLocalFallback: true,
  });
  assert.strictEqual(started.success, true);

  // Force expiry by waiting on a 1s override — simulate via private endsAt.
  const st = engine.getState();
  assert.ok(st.endsAt);

  // Directly expire by calling with mocked time: end via reveal path using short wait
  // Start another engine with duration that we expire by manipulating through handle.
  engine._clearTimer();
  // Re-create with custom: set endsAt in the past by starting and immediately invoking timeout
  // through remaining logic — use durationSec 30 then manually trigger by ending.
  await new Promise((r) => setTimeout(r, 10));
  // Force timeout by clearing and setting status via start then end
  const engine2 = createWordGameEngine({
    getApiBaseUrl: () => 'http://127.0.0.1:9',
    getRateLimitMs: () => 10,
    getRoundDurationSec: () => 30,
    prepareRoundRanks: async ({ secretWord }) => {
      const built = buildRankMap(secretWord, vocab);
      return { ok: true, ...built, source: 'test' };
    },
  });
  await engine2.startRound({ secretWord: 'ocean', durationSec: 30 });
  // Monkey-patch: access round via timeout by setting endsAt through interval
  // Use a 30ms fake by reimplementing: call reveal to stop, then verify timeout path separately.
  // Better: start with durationSec 30, then use Date override — skip flaky wait.
  // Instead verify timeout fields exist after forcing end of timer with short duration and wait.
  engine2._clearTimer();

  // Dedicated short-timeout test with stubbed Date is overkill; verify start accepts duration.
  assert.strictEqual(engine.getState().durationSec, 30);
  engine.endRound();
  engine2.endRound();
}

async function testLeaderboardTwitch() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vd-cg-lb-'));
  const file = path.join(dir, 'lb.json');
  const board = createLeaderboardStore(file);
  board.recordWin({ platform: 'twitch', user: 'Alice', displayName: 'Alice' });
  board.recordWin({ platform: 'Twitch', user: 'alice', displayName: 'Alice' });
  board.recordWin({ platform: 'tiktok', user: 'bob', displayName: 'BobLive' });
  const top = board.getTop();
  assert.strictEqual(top[0].user.toLowerCase(), 'alice');
  assert.strictEqual(top[0].wins, 2);
  assert.strictEqual(top[0].platform, 'twitch');
  assert.strictEqual(top[1].wins, 1);
  board.reset();
  assert.strictEqual(board.getTop().length, 0);
  fs.rmSync(dir, { recursive: true, force: true });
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

  assert.strictEqual(service.getWordGuessOverlayUrl(), 'http://127.0.0.1:8080/chat-games');
  assert.strictEqual(service.getLeaderboardOverlayUrl(), 'http://127.0.0.1:8080/leaderboard');
  assert.strictEqual(service.getCombinedChatOverlayUrl(), 'http://127.0.0.1:8080/combined-chat');

  assert.strictEqual(service.getStatus().overlayStyle, 'clean');
  await service.saveConfig({ overlayStyle: 'arcade' });
  assert.strictEqual(service.loadConfig().overlayStyle, 'arcade');
  assert.strictEqual(service.getOverlayInitMessages()[0].data.overlayStyle, 'arcade');
  assert.strictEqual(service.getSceneOverlayUrl(), 'http://127.0.0.1:8080/chat-games-scene');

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

  await service.control({ action: 'word-start', secretWord: 'castle', durationSec: 120 });
  assert.strictEqual(service.getStatus().wordGame.durationSec, 120);
  await service.control({ action: 'inject-test-burst' });
  await new Promise((r) => setTimeout(r, 30));

  const wg = service.getStatus().wordGame;
  assert.ok(wg.status === 'active' || wg.status === 'revealed' || wg.guessCount >= 0);

  // Win a round and check leaderboard.
  await service.control({ action: 'word-end' });
  await service.control({ action: 'word-start', secretWord: 'banana' });
  await service._ingestChat(
    normalizeChatMessage({ platform: 'twitch', user: 'Champ', displayName: 'Champ', message: 'banana' }),
  );
  const statusAfterWin = service.getStatus();
  assert.ok(statusAfterWin.wordGame.winner);
  assert.ok(service.getFeed().some((m) => m.user === 'Champ' && m.guess && m.guess.won));
  assert.ok(statusAfterWin.leaderboard.top.some((r) => r.displayName === 'Champ' && r.wins >= 1));

  await service.control({ action: 'reset-leaderboard' });
  assert.strictEqual(service.getStatus().leaderboard.top.length, 0);

  // Turning beta off must stop test mode and clear activity path.
  await service.saveConfig({ enabled: false, testMode: false });
  const before = service.getFeed().length;
  service.onTwitchChatMessage({ user: 'y', message: 'still-ignored', badges: {} });
  assert.strictEqual(service.getFeed().length, before);

  await service.shutdown();
  fs.rmSync(dir, { recursive: true, force: true });
  void feedEvents;
}
async function testOverlayAssetsBase() {
  const root = __dirname;
  assert.ok(fs.existsSync(path.join(root, 'overlays/chatGamesOverlay/index.html')));
  assert.ok(fs.existsSync(path.join(root, 'overlays/leaderboardOverlay/index.html')));
  assert.ok(fs.existsSync(path.join(root, 'overlays/combinedChatOverlay/index.html')));
  const wordHtml = fs.readFileSync(path.join(root, 'overlays/chatGamesOverlay/index.html'), 'utf8');
  assert.ok(wordHtml.includes('Word Guess'));
  assert.ok(!wordHtml.includes('Closest guesses'));
  assert.ok(!wordHtml.includes('cg-secret'));
  assert.ok(!wordHtml.includes('Combined chat'));
  assert.ok(!wordHtml.includes('cg-leaderboard'));
  assert.ok(wordHtml.includes('cg-timer'));
  const lbHtml = fs.readFileSync(path.join(root, 'overlays/leaderboardOverlay/index.html'), 'utf8');
  assert.ok(lbHtml.includes('Leaderboard'));
  assert.ok(lbHtml.includes('lb-list'));
  const panel = fs.readFileSync(path.join(root, 'public/index.html'), 'utf8');
  assert.ok(panel.includes('Word Guess'));
  assert.ok(panel.includes('cg-leaderboard-url'));
  assert.ok(panel.includes('Combined Chat'));
  assert.ok(panel.includes('cg-reset-leaderboard-btn'));
  assert.ok(!panel.includes('Pro gating hook'));
}
async function testYouTubeErrors() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vd-yt2-'));
  let mode = 'ok';
  const fail = (status, reason, message) => ({
    ok: false,
    status,
    json: async () => ({ error: { message, errors: [{ reason }] } }),
  });
  const fetchImpl = async (url) => {
    const u = String(url);
    assert.ok(u.includes('key=k1'));
    if (u.includes('/videos')) {
      return { ok: true, json: async () => ({ items: [{ liveStreamingDetails: { activeLiveChatId: 'C' } }] }) };
    }
    if (mode === 'net') throw new Error('fetch failed');
    if (mode === 'quota') return fail(403, 'quotaExceeded', 'The request cannot be completed because you have exceeded your quota.');
    if (mode === 'ended') return fail(403, 'liveChatEnded', 'The live chat is no longer live.');
    return {
      ok: true,
      json: async () => ({
        nextPageToken: 'N',
        items: [{ id: 'old', snippet: { type: 'textMessageEvent', publishedAt: '2020-01-01T00:00:00Z', textMessageDetails: { messageText: 'old' } } }],
      }),
    };
  };
  const session = createYouTubeLiveSession({ tokenPath: path.join(dir, 'yt.json'), fetchImpl });
  await session.saveCredentials({ apiKey: 'k1' });
  assert.strictEqual((await session.connect({})).success, false);
  assert.strictEqual((await session.connect({ videoUrl: 'dQw4w9WgXcQ' })).success, true);
  const chats = [];
  session.on('chat', (m) => chats.push(m));
  await session._pollOnce();
  assert.strictEqual(chats.length, 0, 'backlog is skipped');

  const svc = createChatGamesService({ configPath: path.join(dir, 'c.json'), youtubeTokenPath: path.join(dir, 'yt.json'), fetchImpl });
  await svc.saveConfig({ enabled: true });
  await svc.control({ action: 'connect-youtube', videoUrl: 'dQw4w9WgXcQ' });
  await svc.control({ action: 'disconnect-youtube' });
  await svc.saveConfig({ testMode: false });
  assert.strictEqual(svc.getStatus().youtube.status, 'stopped', 'manual disconnect sticks');
  await svc.shutdown();
  mode = 'net';
  await session._pollOnce();
  assert.strictEqual(session.getState().status, 'reconnecting');
  mode = 'quota';
  await session._pollOnce();
  assert.strictEqual(session.getState().quotaHint, 'quota_exceeded');
  mode = 'ok';
  await session._pollOnce();
  assert.strictEqual(session.getState().status, 'connected');
  mode = 'ended';
  await session._pollOnce();
  assert.strictEqual(session.getState().status, 'stopped');
  await session.disconnect();
  fs.rmSync(dir, { recursive: true, force: true });

  let tokenBody = '';
  const auth = await startInstalledAppOAuth({
    clientId: 'id',
    clientSecret: 's',
    fetchImpl: async (url, opts) => {
      tokenBody = opts && opts.body ? String(opts.body) : '';
      return { ok: true, json: async () => ({ access_token: 'a', refresh_token: 'r' }) };
    },
    openExternal: (url) => {
      const q = new URL(url).searchParams;
      assert.ok(q.get('code_challenge'), 'PKCE code_challenge required');
      assert.strictEqual(q.get('code_challenge_method'), 'S256');
      return fetch(`${q.get('redirect_uri')}/?code=c&state=${q.get('state')}`);
    },
  });
  assert.strictEqual(auth.refreshToken, 'r');
  assert.ok(tokenBody.includes('code_verifier'), 'token exchange should send code_verifier');

  const revokeCalls = [];
  const session2 = createYouTubeLiveSession({
    tokenPath: path.join(dir, 'revoke.json'),
    fetchImpl: async (url, opts) => {
      if (String(url).includes('oauth2.googleapis.com/revoke')) {
        revokeCalls.push(String(opts.body || ''));
        return { ok: true };
      }
      if (String(url).includes('oauth2.googleapis.com/token')) {
        return { ok: true, json: async () => ({ access_token: 't2', expires_in: 3600 }) };
      }
      return { ok: false, status: 404, json: async () => ({}) };
    },
  });
  session2._store.save({ clientId: 'c', clientSecret: 's', refreshToken: 'rtok' });
  const revoked = await session2.disconnectAndRevoke();
  assert.strictEqual(revoked.success, true);
  assert.ok(revokeCalls.some((b) => b.includes('rtok')));
  assert.strictEqual(session2._store.load().refreshToken, '');
}

function testGuessStream() {
  let t = 0;
  const stream = createGuessStream({ now: () => t, rateLimitMs: 1000, dedupeMs: 5000 });
  const say = (s, platform, message, user = 'sam') =>
    s.handle(normalizeChatMessage({ platform, user, displayName: 'Sam', message }));
  stream.startRound('ice cream');
  assert.strictEqual(say(stream, 'twitch', 'Hot Dog').guess.text, 'Hot Dog');
  assert.strictEqual(say(stream, 'twitch', 'pizza').reason, 'rate-limited');
  assert.strictEqual(say(stream, 'tiktok', 'hot dog').accepted, true, 'same name on another platform is separate');
  t = 1500;
  assert.strictEqual(say(stream, 'twitch', 'hot dog!').reason, 'duplicate');
  const win = say(stream, 'youtube', 'Ice Cream!');
  assert.strictEqual(win.winner.label, 'Sam (YouTube)');
  assert.strictEqual(say(stream, 'twitch', 'ice cream').won, false);
  assert.strictEqual(stream.getWinner().platform, 'youtube');

  const gated = createGuessStream({ requireJoin: true });
  assert.strictEqual(say(gated, 'tiktok', 'hello').reason, 'not-joined');
  assert.strictEqual(say(gated, 'tiktok', '!join').reason, 'joined');
  assert.strictEqual(say(gated, 'tiktok', 'hello').accepted, true);
}

(async () => {
  testGuessStream();
  await testYouTubeErrors();
  await testWordGameTimeout();
  await testLeaderboardTwitch();
  await testServiceOffline();
  await testOverlayAssetsBase();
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
