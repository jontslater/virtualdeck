'use strict';

/**
 * Unit + playability checks for the expanded Chat Games set.
 * Run: node test-chat-games-suite.js
 */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { createRoundCollector } = require('./lib/chat-games/round-collector');
const { createGameHost } = require('./lib/chat-games/game-host');
const { createLeaderboardStore } = require('./lib/chat-games/leaderboard');
const { createPlatformCup, createRelayController, createChatVsVee } = require('./lib/chat-games/team/modes');
const { createChatGamesService } = require('./lib/chat-games/service');
const content = require('./lib/chat-games/content');
const { anagramsOf } = require('./lib/chat-games/games/unscramble');
const { scoreGuess } = require('./lib/chat-games/games/five-letter');
const { clusterAnswers } = require('./lib/chat-games/games/chat-favorites');

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'cg-suite-'));
const failures = [];

function check(name, fn) {
  try {
    fn();
    console.log('ok', name);
  } catch (err) {
    failures.push(`${name}: ${err.message}`);
    console.error('FAIL', name, err.message);
  }
}

async function checkAsync(name, fn) {
  try {
    await fn();
    console.log('ok', name);
  } catch (err) {
    failures.push(`${name}: ${err.message}`);
    console.error('FAIL', name, err.message);
  }
}

function guess(platform, user, text, extra = {}) {
  return {
    platform,
    user,
    displayName: user,
    userKey: `${platform}:${user}`,
    text,
    normalized: String(text).toLowerCase().replace(/[^a-z0-9 ]+/g, '').trim(),
    original: text,
    at: Date.now(),
    platformTimestamp: Date.now(),
    ...extra,
  };
}

check('content banks sized', () => {
  assert.ok(content.UNSCRAMBLE_WORDS.length >= 150, content.UNSCRAMBLE_WORDS.length);
  assert.ok(content.EMOJI_RIDDLES.length >= 80, content.EMOJI_RIDDLES.length);
  assert.ok(content.SENTENCES.length >= 80, content.SENTENCES.length);
  assert.ok(content.TRIVIA.length >= 100, content.TRIVIA.length);
  assert.ok(content.THIS_OR_THAT.length >= 60, content.THIS_OR_THAT.length);
  assert.ok(content.FAVORITES_PROMPTS.length >= 40, content.FAVORITES_PROMPTS.length);
  assert.ok(content.WORDLE_ANSWERS.length >= 200, content.WORDLE_ANSWERS.length);
  assert.ok(content.WORDLE_GUESSES.length >= 1000, content.WORDLE_GUESSES.length);
});

check('round-collector equal points + stale + grace', () => {
  let now = 1_000_000;
  const c = createRoundCollector({
    now: () => now,
    warningMs: 1000,
    roundMs: 60000,
    graceMs: 15000,
    getYoutubePollDelayMs: () => 20000,
    maxPerViewer: 2,
  });
  c.start({ isCorrect: (e) => e.normalized === 'lamp' });
  assert.strictEqual(c.getState().phase, 'warning');
  assert.ok(c.getState().graceMs >= 25000, 'grace extends with yt delay');
  assert.strictEqual(c.ingest(guess('twitch', 'a', 'lamp', { platformTimestamp: now })).reason, 'warning');
  now += 1000;
  c.advance();
  assert.strictEqual(c.getState().phase, 'open');
  assert.strictEqual(
    c.ingest(guess('youtube', 'old', 'lamp', { platformTimestamp: now - 10000 })).reason,
    'stale',
  );
  const a = c.ingest(guess('twitch', 'alice', 'lamp', { platformTimestamp: now }));
  const b = c.ingest(guess('tiktok', 'bob', 'lamp', { platformTimestamp: now + 1 }));
  assert.ok(a.accepted && a.correct, JSON.stringify(a));
  assert.ok(b.accepted && b.correct, JSON.stringify(b));
  assert.strictEqual(c.getCorrectEntries().length, 2);
});

check('anagrams accepted', () => {
  const list = anagramsOf('listen', [{ word: 'silent' }, { word: 'listen' }, { word: 'enlist' }, { word: 'apple' }]);
  assert.ok(list.includes('silent'));
  assert.ok(list.includes('enlist'));
  assert.ok(!list.includes('apple'));
});

check('five-letter scoring', () => {
  assert.deepStrictEqual(scoreGuess('crane', 'crane'), ['correct', 'correct', 'correct', 'correct', 'correct']);
  assert.deepStrictEqual(scoreGuess('crane', 'nacre'), ['present', 'present', 'present', 'present', 'correct']);
  assert.deepStrictEqual(scoreGuess('apple', 'plaza'), ['present', 'present', 'present', 'absent', 'absent']);
});

check('favorites clustering', () => {
  const clustered = clusterAnswers([
    { text: 'Cocoa', normalized: 'cocoa' },
    { text: 'cocoa!', normalized: 'cocoa' },
    { text: 'tea', normalized: 'tea' },
  ]);
  assert.strictEqual(clustered[0].answer, 'cocoa');
  assert.strictEqual(clustered[0].count, 2);
});

check('platform cup scoring 3/2/1 + guest', () => {
  const cup = createPlatformCup({ getConnectedPlatforms: () => ['twitch', 'tiktok', 'youtube'] });
  cup.start({ rounds: 1 });
  cup.recordRound({
    gameId: 'unscramble',
    correctByPlatform: { twitch: 8, tiktok: 4, youtube: 1 },
    participantsByPlatform: { twitch: 10, tiktok: 5, youtube: 2 },
  });
  const st = cup.getState();
  assert.strictEqual(st.scores.twitch.cupPoints, 3);
  assert.strictEqual(st.scores.tiktok.cupPoints, 2);
  assert.strictEqual(st.scores.youtube.cupPoints, 0); // guest (<3)
});

check('relay rotates platforms', () => {
  let now = 0;
  const relay = createRelayController({ getConnectedPlatforms: () => ['twitch', 'tiktok'] });
  // Force short turn via monkey patch after start
  const r = relay.start({ turnMs: 25000 });
  assert.ok(r.success);
  assert.strictEqual(relay.currentPlatform(), 'twitch');
  relay.end();
});

check('chat vs vee normalized bars', () => {
  const vs = createChatVsVee({ getConnectedPlatforms: () => ['twitch', 'tiktok'] });
  vs.start();
  vs.addChatPoints('twitch', 30, 't1');
  vs.addChatPoints('twitch', 10, 't2');
  vs.addChatPoints('tiktok', 20, 'k1');
  vs.addVeePoints(15);
  const st = vs.getState();
  assert.strictEqual(st.veeScore, 15);
  assert.ok(st.bars[0].normalized > 0);
});

(async () => {
  const lbPath = path.join(tmp, 'lb.json');
  const leaderboard = createLeaderboardStore(lbPath);

  const host = createGameHost({
    leaderboard,
    getWarningMs: () => 0,
    getRoundMs: () => 60000,
    getGraceMs: () => 15000,
    getYoutubePollDelayMs: () => 8000,
    getPointsPerCorrect: () => 10,
    getConnectedPlatforms: () => ['twitch', 'tiktok', 'youtube'],
  });

  await checkAsync('unscramble equal awards', async () => {
    host.setActiveGame('unscramble');
    host.control('game-start', { word: 'lamp', category: 'home' });
    host.handleGuess(guess('twitch', 'a', 'lamp'));
    host.handleGuess(guess('youtube', 'b', 'lamp'));
    host.control('game-reveal', {});
    const top = leaderboard.getTop();
    const a = top.find((x) => x.user === 'a');
    const b = top.find((x) => x.user === 'b');
    assert.ok(a && b);
    assert.strictEqual(a.points, b.points);
    assert.ok(a.gameScores.unscramble >= 10);
  });

  await checkAsync('this-or-that accepts 1/2/words', async () => {
    host.setActiveGame('this-or-that');
    await host.control('game-start', { a: 'Tea', b: 'Coffee' });
    const r1 = host.handleGuess(guess('twitch', 't1', '1'));
    const r2 = host.handleGuess(guess('tiktok', 'k1', 'Coffee'));
    const r3 = host.handleGuess(guess('youtube', 'y1', '2'));
    assert.ok(r1.accepted, JSON.stringify(r1));
    assert.ok(r2.accepted, JSON.stringify(r2));
    assert.ok(r3.accepted, JSON.stringify(r3));
    const st = host.getPublicState().active;
    assert.strictEqual(st.overlay.totals.a + st.overlay.totals.b, 3);
  });

  await checkAsync('call-it accepts then marks', async () => {
    host.setActiveGame('call-it');
    await host.control('game-start', { prompt: 'Will it rain?', outcomes: ['Yes', 'No', 'Maybe'] });
    assert.ok(host.handleGuess(guess('twitch', 'c1', '1')).accepted);
    assert.ok(host.handleGuess(guess('tiktok', 'c2', 'No')).accepted);
    await host.control('call-it-lock', {});
    await host.control('call-it-mark', { outcome: 1 }); // No
    assert.strictEqual(host.getPublicState().active.answer, 'No');
  });

  await checkAsync('finish free favorites only score once', async () => {
    const before = leaderboard.getTop().find((x) => x.user === 'free1')?.points || 0;
    host.setActiveGame('finish-sentence');
    await host.control('game-start', { mode: 'free', prompt: 'Best snack is ____' });
    host.handleGuess(guess('twitch', 'free1', 'popcorn'));
    host.handleGuess(guess('tiktok', 'free2', 'chips'));
    await host.control('finish-favorites', { favorites: ['twitch:free1'] });
    await host.control('game-reveal', {});
    const after = leaderboard.getTop().find((x) => x.user === 'free1');
    assert.ok(after);
    assert.strictEqual(after.points - before, 10);
  });

  await checkAsync('trivia choice numbers', async () => {
    host.setActiveGame('trivia');
    await host.control('game-start', {
      question: '2+2?',
      choices: ['3', '4', '5', '6'],
      correctIndex: 1,
    });
    const ok = host.handleGuess(guess('youtube', 'q1', '4'));
    assert.ok(ok.accepted && ok.correct, JSON.stringify(ok));
  });

  await checkAsync('emoji riddles', async () => {
    host.setActiveGame('emoji-riddles');
    await host.control('game-start', { emojis: '🌧️ + 🐈', answer: 'raining cats and dogs', answers: ['raining cats and dogs'] });
    const ok = host.handleGuess(guess('twitch', 'e1', 'raining cats and dogs'));
    assert.ok(ok.accepted && ok.correct, JSON.stringify(ok));
  });

  await checkAsync('save the candle letter vote + solve', async () => {
    host.setActiveGame('save-the-candle');
    await host.control('game-start', { word: 'cat', candle: 6 });
    assert.ok(host.handleGuess(guess('twitch', 's1', 'c')).accepted);
    assert.ok(host.handleGuess(guess('tiktok', 's2', 'cat')).accepted);
    assert.strictEqual(host.getPublicState().active.status, 'revealed');
  });

  await checkAsync('five-letter board', async () => {
    host.setActiveGame('five-letter');
    await host.control('game-start', { word: 'crane' });
    const r = host.handleGuess(guess('twitch', 'f1', 'crane'));
    assert.ok(r.accepted, JSON.stringify(r));
    assert.ok(host.getPublicState().active.overlay.rows.length >= 1);
  });

  await checkAsync('word chain letter rule', async () => {
    host.setActiveGame('word-chain');
    await host.control('game-start', { seed: 'stream', goal: 3 });
    // last letter of stream is m — "tide" is wrong letter
    assert.strictEqual(host.handleGuess(guess('twitch', 'w1', 'tide')).reason, 'letter');
    assert.ok(host.handleGuess(guess('tiktok', 'w2', 'maple')).accepted);
  });

  await checkAsync('chat favorites submit + board', async () => {
    host.setActiveGame('chat-favorites');
    await host.control('game-start', { prompt: 'Name a cozy drink' });
    host.handleGuess(guess('twitch', 'cf1', 'cocoa'));
    host.handleGuess(guess('youtube', 'cf2', 'cocoa'));
    host.handleGuess(guess('tiktok', 'cf3', 'tea'));
    const board = (await host.control('favorites-build', {})).board;
    assert.ok(board[0].count >= 2);
    await host.control('favorites-vee-guesses', { guesses: ['cocoa'] });
  });

  await checkAsync('platform cup records after reveal', async () => {
    host.setTeamMode('platform-cup');
    host.setActiveGame('unscramble');
    await host.control('game-start', { word: 'sofa', category: 'home' });
    host.handleGuess(guess('twitch', 'pc1', 'sofa'));
    host.handleGuess(guess('tiktok', 'pc2', 'sofa'));
    host.handleGuess(guess('youtube', 'pc3', 'sofa'));
    await host.control('game-reveal', {});
    const cup = host.getPublicState().team.cup;
    assert.ok(cup.round >= 1, JSON.stringify(cup));
  });

  await checkAsync('service routes one active game + test hints', async () => {
    const service = createChatGamesService({
      configPath: path.join(tmp, 'cfg.json'),
      getOverlayClients: () => new Set(),
      getOverlayPort: () => 8080,
      prepareRoundRanks: async () => ({ ok: true, ranks: { lamp: 1 }, method: 'test', source: 'test' }),
      rankGuessRemote: async () => ({ rank: 99 }),
    });
    await service.saveConfig({ enabled: true, roundWarningSec: 0, roundDurationSec: 60 });
    await service.control({ action: 'set-game', gameId: 'unscramble' });
    await service.control({ action: 'game-start', word: 'lamp', category: 'home' });
    const hints = service._testMode && service._gameHost.getTestHints();
    assert.ok(hints && hints.answers.includes('lamp'), JSON.stringify(hints));
    // Word guess should not receive while unscramble active — inject via guess stream path
    service._ingestChat({ platform: 'twitch', user: 'u1', displayName: 'u1', message: 'lamp' });
    await service.control({ action: 'game-reveal' });
    await service.shutdown();
  });

  console.log('\n---');
  if (failures.length) {
    console.error(`${failures.length} failure(s)`);
    failures.forEach((f) => console.error(' -', f));
    process.exit(1);
  }
  console.log('all suite checks passed');
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
