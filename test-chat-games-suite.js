'use strict';

const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { createRoundCollector, graceFor } = require('./lib/chat-games/round-collector');
const { createGameHost } = require('./lib/chat-games/game-host');
const { createLeaderboardStore } = require('./lib/chat-games/leaderboard');
const { createChatGamesService } = require('./lib/chat-games/service');
const { createGuessStream } = require('./lib/chat-games/guess-stream');
const { normalizeChatMessage } = require('./lib/chat-games/message');
const { containsProfanity, safeFreeText } = require('./lib/chat-games/profanity');
const { anagramsOf, clusterAnswers } = require('./lib/chat-games/games/round-games');
const { scoreGuess, topCandidate } = require('./lib/chat-games/games/coop-games');
const T = require('./lib/chat-games/team/modes');
const content = require('./lib/chat-games/content');

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'cg-suite-'));
const PLATFORMS = ['twitch', 'tiktok', 'youtube'];
const tests = [];
const test = (name, fn) => tests.push({ name, fn });

let clock = 1_800_000_000_000;
const now = () => clock;
const wait = (ms) => { clock += ms; };
const guess = (platform, user, text, extra = {}) => ({ userKey: `${platform}:${user}`, user, displayName: user, platform, text, original: text, at: clock, platformTimestamp: clock, ...extra });

let n = 0;
function makeHost(extra = {}) {
  const leaderboard = createLeaderboardStore(path.join(tmp, `lb${(n += 1)}.json`));
  const host = createGameHost({ now, leaderboard, getWarningMs: () => 0, getRoundMs: () => 60000, ...extra });
  const h = {
    host, leaderboard,
    start(id, opts) { host.setActiveGame(id); const r = host.control('game-start', opts || {}); assert.ok(r.success, r.error); return r; },
    say: (p, u, t, x) => host.handleGuess(guess(p, u, t, x)),
    act: (a, p) => host.control(a, p || {}),
    tick(ms = 0) { wait(ms); host.games[host.getActiveGameId()].tick(); },
    get s() { return host.getPublicState().active; },
    get o() { return host.getPublicState().active.overlay; },
    pts: (u) => (leaderboard.getTop(50).find((r) => r.user === u) || { points: 0 }).points,
  };
  return h;
}

test('content banks are sizeable, unique and clean', () => {
  const check = (list, min, key = (x) => x) => {
    assert.ok(list.length >= min, `${list.length} < ${min}`);
    assert.strictEqual(new Set(list.map((x) => String(key(x)).toLowerCase())).size, list.length, `duplicate in ${JSON.stringify(list[0])}`);
    for (const x of list) assert.ok(!containsProfanity(JSON.stringify(x)), JSON.stringify(x));
  };
  check(content.UNSCRAMBLE_WORDS, 150, (x) => x.word);
  check(content.EMOJI_RIDDLES, 80, (x) => x.answer);
  check(content.SENTENCES, 80, (x) => x.prompt);
  check(content.FREE_PROMPTS, 20);
  check(content.TRIVIA, 100, (x) => x.question);
  check(content.THIS_OR_THAT, 60, (x) => `${x.a}|${x.b}`);
  check(content.FAVORITES_PROMPTS, 40);
  for (const t of content.TRIVIA) assert.ok(t.choices.length === 4 && t.choices[t.correctIndex], t.question);
  for (const s of content.SENTENCES) assert.ok(s.prompt.includes('__'), s.prompt);
  const dict = new Set(content.WORDLE_GUESSES);
  assert.ok(dict.size >= 3000);
  for (const w of content.WORDLE_ANSWERS) assert.ok(/^[a-z]{5}$/.test(w) && dict.has(w), w);
  assert.ok(content.COMMON_WORDS.length >= 5000);
});

test('collector: warning, fixed window, grace and stale messages', () => {
  const c = createRoundCollector({ now, warningMs: 10000, roundMs: 5000, graceMs: 1000 });
  let s = c.start();
  assert.strictEqual(s.phase, 'warning');
  assert.strictEqual(s.roundMs, 60000);
  assert.strictEqual(s.graceMs, 15000);
  assert.strictEqual(c.ingest(guess('twitch', 'a', 'x')).reason, 'warning');
  wait(10000); c.advance();
  s = c.getState();
  assert.strictEqual(s.phase, 'open');
  assert.strictEqual(c.ingest(guess('youtube', 'old', 'x', { platformTimestamp: clock - 20000 })).reason, 'stale');
  assert.ok(c.ingest(guess('twitch', 'a', 'x'), { correct: true }).accepted);
  assert.strictEqual(c.ingest(guess('twitch', 'a', 'x'), { correct: true }).reason, 'already-correct');
  wait(68000); c.advance();
  assert.strictEqual(c.getState().phase, 'grace');
  assert.ok(c.ingest(guess('youtube', 'b', 'x', { platformTimestamp: s.endAt - 1000 }), { correct: true }).accepted);
  assert.strictEqual(c.ingest(guess('twitch', 'c', 'x')).reason, 'late');
  assert.ok(c.ingest({ userKey: 'k', platform: 'tiktok', text: 'x', at: s.endAt - 10 }).accepted, 'falls back to arrival time');
  wait(8000); c.advance();
  assert.strictEqual(c.getState().phase, 'closed');
  assert.strictEqual(c.getCorrectEntries().length, 2);
  assert.strictEqual(c.ingest(guess('twitch', 'd', 'x')).reason, 'inactive');
  assert.strictEqual(createRoundCollector({ now, roundMs: 999999 }).start().roundMs, 120000);
});

test('collector: grace grows with YouTube delay; per-viewer cap', () => {
  assert.strictEqual(graceFor(15000, 4000), 15000);
  assert.strictEqual(graceFor(15000, 25000), 30000);
  const c = createRoundCollector({ now, warningMs: 0, getYoutubePollDelayMs: () => 20000 });
  assert.strictEqual(c.start({ maxPerViewer: 2 }).graceMs, 25000);
  c.ingest(guess('twitch', 'a', '1')); c.ingest(guess('twitch', 'a', '2'));
  assert.strictEqual(c.ingest(guess('twitch', 'a', '3')).reason, 'cap');
  c.end();
});

test('platform timestamps and original text reach guess events', () => {
  const t = Date.parse('2027-01-01T10:00:00Z');
  const stream = createGuessStream();
  const got = [];
  stream.on('guess', (g) => got.push(g));
  stream.handle(normalizeChatMessage({ platform: 'youtube', user: 'a', message: '🍕!', publishedAt: '2027-01-01T10:00:00Z' }));
  stream.handle(normalizeChatMessage({ platform: 'twitch', user: 'b', message: 'hi', tags: { 'tmi-sent-ts': String(t) } }));
  stream.handle(normalizeChatMessage({ platform: 'tiktok', user: 'c', message: 'hi', createTime: String(t) }));
  stream.handle(normalizeChatMessage({ platform: 'tiktok', user: 'd', message: 'hi' }));
  assert.deepStrictEqual(got.slice(0, 3).map((g) => g.platformTimestamp), [t, t, t]);
  assert.strictEqual(got[0].original, '🍕!');
  assert.ok(Math.abs(got[3].platformTimestamp - Date.now()) < 5000);
});

test('profanity filter', () => {
  assert.ok(containsProfanity('what the fuck'));
  assert.ok(!containsProfanity('classic assassin cocktail'));
  assert.strictEqual(safeFreeText('visit www.spam.com'), '');
});

test('unscramble: equal points, hints, anagrams, hidden answer', () => {
  assert.ok(anagramsOf('listen', ['silent', 'enlist', 'other']).includes('silent'));
  const h = makeHost();
  h.start('unscramble', { word: 'listen', category: 'actions' });
  assert.notStrictEqual(h.o.jumble, 'LISTEN');
  assert.strictEqual(h.o.category, null);
  assert.ok(h.say('twitch', 'a', 'Listen!').correct);
  h.tick(31000);
  assert.strictEqual(h.o.category, 'actions');
  assert.strictEqual(h.o.firstLetter, null);
  assert.ok(h.say('youtube', 'b', 'silent').correct);
  h.say('tiktok', 'c', 'nope');
  h.tick(15000);
  assert.strictEqual(h.o.firstLetter, 'L');
  assert.ok(!JSON.stringify(h.s).toLowerCase().includes('listen'));
  assert.ok(h.s.teaser.includes('Someone from YouTube got it!'));
  assert.ok(h.host.shouldMask('is it listen?'));
  h.tick(15000); h.tick(15000);
  assert.strictEqual(h.s.answer, 'listen');
  assert.deepStrictEqual([h.pts('a'), h.pts('b'), h.pts('c')], [10, 10, 0]);
  const row = h.leaderboard.getTop().find((r) => r.user === 'b');
  assert.strictEqual(row.platform, 'youtube');
  assert.strictEqual(row.gameScores.unscramble, 10);
  assert.ok(row.lastWinAt > 0);
  h.act('game-reveal');
  assert.strictEqual(h.pts('a'), 10, 'no double scoring');
});

test('emoji riddles: multiword and custom', () => {
  const h = makeHost();
  h.start('emoji-riddles', { emojis: '🌧️🐈🐕', answer: 'raining cats and dogs, cats and dogs' });
  assert.strictEqual(h.o.words, 4);
  assert.ok(h.say('twitch', 'a', "Raining cats and dogs").correct);
  assert.ok(h.say('tiktok', 'b', 'cats and dogs').correct);
  h.act('game-reveal');
  assert.strictEqual(h.pts('b'), 10);
  assert.ok(!h.act('game-start', { emojis: '🐈' }).success);
});

test('finish the sentence: blank and free answers', () => {
  const h = makeHost();
  h.start('finish-sentence', { prompt: 'Better late than ____', answer: 'never' });
  h.say('twitch', 'a', 'never'); h.say('twitch', 'b', 'early');
  h.act('game-reveal');
  assert.deepStrictEqual([h.pts('a'), h.pts('b')], [10, 0]);
  h.start('finish-sentence', { mode: 'free', prompt: 'Best snack is ____' });
  assert.ok(h.say('tiktok', 'c', 'popcorn').accepted);
  assert.ok(!h.say('tiktok', 'c', 'chips').accepted);
  assert.ok(!h.say('twitch', 'd', 'shit').accepted);
  h.say('twitch', 'e', 'chips');
  assert.ok(!JSON.stringify(h.s).includes('popcorn'));
  h.tick(60000); h.tick(15000);
  assert.strictEqual(h.s.status, 'hold');
  assert.strictEqual(h.host.getPanelState().responses.length, 2);
  h.act('finish-favorites', { favorites: ['tiktok:c'] });
  h.act('game-reveal');
  assert.strictEqual(h.o.favorites[0].text, 'popcorn');
  assert.deepStrictEqual([h.pts('c'), h.pts('e')], [10, 0]);
});

test('trivia: one guess, number or text', () => {
  const h = makeHost();
  h.start('trivia', { question: 'Largest planet?', choices: ['Mars', 'Jupiter', 'Venus', 'Earth'], correctIndex: 1 });
  assert.ok(h.say('twitch', 'a', '2').correct);
  assert.ok(h.say('youtube', 'b', 'jupiter').correct);
  h.say('tiktok', 'c', '1');
  assert.strictEqual(h.say('tiktok', 'c', '2').reason, 'cap');
  assert.strictEqual(h.o.correct, null);
  h.act('game-reveal');
  assert.deepStrictEqual(h.o.totals, [1, 2, 0, 0]);
  assert.deepStrictEqual([h.pts('a'), h.pts('b'), h.pts('c')], [10, 10, 0]);
});

test('this or that: totals per platform and emoji options', () => {
  const h = makeHost();
  h.start('this-or-that', { a: 'Tea', b: 'Coffee' });
  h.say('twitch', 'a', '1'); h.say('tiktok', 'b', 'coffee'); h.say('youtube', 'c', '2');
  assert.ok(!h.say('twitch', 'a', '2').accepted);
  assert.deepStrictEqual(h.o.totals, [1, 2]);
  assert.deepStrictEqual(h.o.byPlatform.tiktok, [0, 1]);
  h.act('game-reveal');
  assert.strictEqual(h.pts('a'), 2);
  h.start('this-or-that', { a: '🍕', b: '🌮' });
  assert.ok(h.say('twitch', 'a', '🌮').accepted);
  assert.deepStrictEqual(h.o.totals, [0, 1]);
});

test('call it: lock, mark, free points', () => {
  const h = makeHost();
  h.start('call-it', { prompt: 'Rain?', outcomes: ['Yes', 'No', 'Maybe'] });
  h.say('twitch', 'a', '1'); h.say('tiktok', 'b', '2'); h.say('youtube', 'c', 'no');
  h.act('call-it-lock');
  h.tick(15000);
  assert.strictEqual(h.s.status, 'hold');
  assert.ok(!h.say('twitch', 'd', '1').accepted);
  h.act('call-it-mark', { outcome: 1 });
  assert.strictEqual(h.s.answer, 'No');
  assert.deepStrictEqual([h.pts('a'), h.pts('b'), h.pts('c')], [0, 10, 10]);
  assert.ok(!h.act('call-it-mark', { outcome: 0 }).success);
  assert.ok(!h.act('game-start', { outcomes: ['only'] }).success);
});

test('chat favorites: clustering, hidden board, scoring', () => {
  const cl = clusterAnswers(['Cookies', 'a cookie', 'cookie!', 'milk'].map((value) => ({ value })));
  assert.strictEqual(cl[0].count, 3);
  const h = makeHost();
  h.start('chat-favorites', { prompt: 'Name something cozy' });
  h.say('twitch', 'a', 'blanket'); h.say('tiktok', 'b', 'blankets'); h.say('youtube', 'c', 'cocoa');
  h.act('favorites-build');
  assert.strictEqual(h.o.board.length, 2);
  assert.ok(!JSON.stringify(h.s).includes('blanket'));
  h.act('favorites-vee-guesses', { guesses: ['a blanket', 'socks'] });
  assert.strictEqual(h.o.board[0].answer, 'blanket');
  assert.strictEqual(h.o.board[1].answer, null);
  assert.deepStrictEqual(h.o.misses, ['socks']);
  h.act('game-reveal');
  assert.strictEqual(h.pts('a'), 10);
  assert.strictEqual(h.pts('b'), 10);
  assert.ok(h.pts('c') > 0 && h.pts('c') < 10);
});

test('save the candle: votes, burn, solve', () => {
  const h = makeHost();
  h.start('save-the-candle', { word: 'lamp' });
  h.say('twitch', 'a', 'z'); h.say('tiktok', 'b', 'z'); h.say('youtube', 'c', 'l');
  h.tick(18000);
  assert.strictEqual(h.o.candle, 5);
  h.say('twitch', 'a', 'l'); h.tick(18000);
  assert.deepStrictEqual(h.o.pattern, ['L', '', '', '']);
  assert.ok(h.say('youtube', 'c', 'lamp').correct);
  assert.strictEqual(h.s.status, 'active');
  h.tick(15000);
  assert.ok(h.o.won);
  assert.deepStrictEqual([h.pts('a'), h.pts('b'), h.pts('c')], [10, 10, 10]);
  h.start('save-the-candle', { word: 'lamp', candle: 1 });
  h.say('twitch', 'd', 'q'); h.tick(18000);
  assert.strictEqual(h.s.status, 'revealed');
  assert.strictEqual(h.pts('d'), 0);
});

test('five-letter board: tiles and partial credit', () => {
  assert.deepStrictEqual(scoreGuess('apple', 'papal'), ['present', 'present', 'correct', 'absent', 'present']);
  const h = makeHost();
  h.start('five-letter', { word: 'crane' });
  assert.ok(!h.say('twitch', 'a', 'zzzzz').accepted);
  h.say('twitch', 'a', 'trace');
  assert.strictEqual(h.say('twitch', 'a', 'slate').reason, 'cap');
  h.tick(15000);
  assert.deepStrictEqual(h.o.rows[0].tiles, ['absent', 'correct', 'correct', 'present', 'correct']);
  h.say('youtube', 'b', 'crane'); h.say('tiktok', 'c', 'crane');
  h.tick(15000);
  assert.ok(h.o.won);
  assert.deepStrictEqual([h.pts('a'), h.pts('b'), h.pts('c')], [7, 10, 10]);
});

test('word chain: rules, categories, scoring', () => {
  assert.strictEqual(topCandidate([{ value: 'x', t: 5 }, { value: 'y', t: 3 }]).value, 'y');
  const h = makeHost();
  h.start('word-chain', { seed: 'lamp', goal: 2 });
  assert.strictEqual(h.say('twitch', 'a', 'tree').reason, 'letter');
  assert.ok(h.say('twitch', 'a', 'pearl').accepted);
  h.tick(20000);
  assert.strictEqual(h.say('tiktok', 'b', 'lamp').reason, 'repeat');
  h.say('tiktok', 'b', 'lemon'); h.tick(20000);
  assert.ok(h.o.won);
  assert.deepStrictEqual([h.pts('a'), h.pts('b')], [5, 5]);
  h.start('word-chain', { seed: 'cat', category: 'animals' });
  assert.strictEqual(h.say('twitch', 'a', 'table').reason, 'invalid');
  assert.ok(h.say('twitch', 'a', 'tiger').accepted);
  h.act('game-end');
});

test('platform cup scoring', () => {
  const rows = T.scoreCupRound({ twitch: 20, tiktok: 4, youtube: 2 }, { twitch: 10, tiktok: 3, youtube: 2 }, PLATFORMS);
  assert.deepStrictEqual(rows.map((r) => [r.platform, r.points, r.guest]), [['tiktok', 3, false], ['twitch', 2, false], ['youtube', 0, true]]);
  assert.deepStrictEqual(T.scoreCupRound({ twitch: 4, tiktok: 4, youtube: 4 }, { twitch: 3, tiktok: 2, youtube: 1 }, PLATFORMS).map((r) => r.points), [3, 2, 1]);
  assert.strictEqual(T.scoreCupRound({ twitch: 4 }, {}, PLATFORMS).length, 1);
  const h = makeHost();
  h.host.setTeamMode('platform-cup');
  for (const id of T.CUP_GAMES) {
    assert.ok(h.act('game-start').success);
    assert.strictEqual(h.s.id, id);
    const hint = h.host.getTestHints();
    for (let i = 0; i < 3; i += 1) { h.say('twitch', `t${i}`, hint.right[0]); h.say('tiktok', `k${i}`, i ? hint.wrong[0] : hint.right[0]); }
    h.act('game-reveal');
  }
  const t = h.host.getPublicState().team;
  assert.ok(t.finished);
  assert.deepStrictEqual(t.winners, ['Twitch']);
  assert.deepStrictEqual(t.rows.map((r) => r.points), [15, 10]);
});

test('relay rotation and fallback', () => {
  const h = makeHost();
  h.host.setTeamMode('relay');
  h.act('game-start', { seed: 'lamp' });
  assert.strictEqual(h.s.id, 'word-chain');
  assert.strictEqual(h.say('tiktok', 'b', 'pearl').reason, 'not-your-turn');
  assert.ok(h.say('twitch', 'a', 'pearl').accepted);
  h.tick(28000);
  const t = h.host.getPublicState().team;
  assert.strictEqual(t.current, 'tiktok');
  assert.deepStrictEqual([t.progress.value, t.progress.goal], [1, 15]);
  h.act('game-end');
  const solo = makeHost({ getConnectedPlatforms: () => ['twitch'] });
  solo.host.setTeamMode('platform-cup');
  assert.strictEqual(solo.host.getPublicState().team.mode, 'chat-vs-vee');
  assert.ok(solo.host.getPublicState().team.fallback);
});

test('chat vs vee', () => {
  const m = T.createChatVsVee(PLATFORMS, { rewardText: 'Silly hat' });
  m.record({ byPlatform: { twitch: 10, tiktok: 2 }, correctByPlatform: { twitch: 6, tiktok: 2 } });
  m.record({ byPlatform: { twitch: 10 }, veeShare: 0.8 });
  m.record({ byPlatform: { twitch: 10 }, noContest: true });
  const s = m.getState();
  assert.deepStrictEqual([s.chat, s.vee, s.rewardText], [1, 1, 'Silly hat']);
  assert.deepStrictEqual(s.rows.map((r) => [r.platform, r.rate]), [['twitch', 30], ['tiktok', 100]]);
});

async function makeService() {
  const dir = fs.mkdtempSync(path.join(tmp, 'svc-'));
  const svc = createChatGamesService({
    configPath: path.join(dir, 'c.json'),
    gameHostOptions: { getWarningMs: () => 0 },
    prepareRoundRanks: async () => ({ ok: true, ranks: { lighthouse: 1, ocean: 5 }, method: 'test', source: 'test' }),
    rankGuessRemote: async () => ({ rank: 99 }),
  });
  await svc.saveConfig({ enabled: true });
  return svc;
}

test('service: one active game, masking, !vote, Word Guess still works', async () => {
  const svc = await makeService();
  const say = (platform, user, message) => svc._ingestChat({ platform, user, message });
  await svc.control({ action: 'word-start', secretWord: 'lighthouse' });
  await svc.control({ action: 'set-game', gameId: 'unscramble' });
  await svc.control({ action: 'game-start', word: 'ocean' });
  await say('twitch', 'a', 'ocean');
  assert.ok(svc.getFeed().at(-1).masked);
  await svc.control({ action: 'game-reveal' });
  assert.strictEqual(svc._leaderboard.getTop()[0].points, 10);
  await svc.control({ action: 'set-game', gameId: 'this-or-that' });
  await svc.control({ action: 'game-start', a: 'Tea', b: 'Coffee' });
  await say('youtube', 'b', '!vote 2');
  assert.deepStrictEqual(svc.getStatus().games.active.overlay.totals, [0, 1]);
  await svc.control({ action: 'word-start', secretWord: 'lighthouse' });
  assert.strictEqual(svc.getStatus().games.active, null);
  await say('tiktok', 'c', 'lighthouse');
  assert.strictEqual(svc._leaderboard.getTop().find((r) => r.user === 'c').wins, 1);
  await svc.shutdown();
});

test('test mode plays every game from all three platforms', async () => {
  const svc = await makeService();
  await svc.control({ action: 'start-test-mode' });
  const host = svc._gameHost;
  const play = (k = 60) => { for (let i = 0; i < k; i += 1) { svc.guessStream.resetLimits(); svc._testMode.step(); } };
  const state = () => svc.getStatus().games.active;
  const ctl = (action, p) => svc.control({ action, ...p });
  for (const id of Object.keys(host.games)) {
    await ctl('set-game', { gameId: id });
    assert.ok((await ctl('game-start')).success, id);
    const seen = new Set();
    const orig = host.games[id].handleGuess;
    host.games[id].handleGuess = (g) => { const r = orig(g); if (r.accepted) seen.add(g.platform); return r; };
    play();
    assert.deepStrictEqual([...seen].sort(), [...PLATFORMS].sort(), id);
    host.games[id].handleGuess = orig;
    for (let i = 0; i < 20 && state().status === 'active' && ['save-the-candle', 'five-letter', 'word-chain'].includes(id); i += 1) {
      host.control('next-turn');
      play(15);
    }
    if (id === 'call-it') await ctl('call-it-mark', { outcome: 0 });
    if (id === 'chat-favorites') { await ctl('favorites-build'); await ctl('favorites-vee-guesses', { guesses: ['blanket'] }); }
    await ctl('game-reveal');
    assert.strictEqual(state().status, 'revealed', id);
    assert.ok(state().results.count > 0, `${id} scored`);
  }
  assert.strictEqual(svc._leaderboard.getTop().length, 0, 'simulated chat stays off the leaderboard');

  await ctl('set-team-mode', { teamMode: 'platform-cup' });
  for (let i = 0; i < 5; i += 1) { await ctl('game-start'); play(); await ctl('game-reveal'); }
  let team = svc.getStatus().games.team;
  assert.ok(team.finished && team.rows.length === 3 && team.winners.length);
  await ctl('set-team-mode', { teamMode: 'relay' });
  await ctl('game-start'); play(); host.control('next-turn');
  assert.strictEqual(svc.getStatus().games.team.progress.value, 1);
  await ctl('set-team-mode', { teamMode: 'chat-vs-vee', rewardText: 'Silly hat' });
  await ctl('set-game', { gameId: 'trivia' });
  await ctl('game-start'); play(); await ctl('game-reveal');
  team = svc.getStatus().games.team;
  assert.strictEqual(team.chat + team.vee, 1);
  assert.strictEqual(team.rows.length, 3);
  await svc.shutdown();
});

(async () => {
  let failed = 0;
  for (const t of tests) {
    try { await t.fn(); console.log(`ok   ${t.name}`); } catch (err) { failed += 1; console.error(`FAIL ${t.name}\n${err.stack}`); }
  }
  fs.rmSync(tmp, { recursive: true, force: true });
  console.log(`${tests.length - failed}/${tests.length} chat games suite tests passed`);
  process.exit(failed ? 1 : 0);
})();
