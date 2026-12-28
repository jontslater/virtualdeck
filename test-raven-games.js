#!/usr/bin/env node
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const games = require('./lib/raven-games');

assert.strictEqual(games.isRavenVtuberGamesEnabled({ env: { VD_RAVEN_VTUBER_GAMES: '1' } }), true);
assert.strictEqual(
  games.isRavenVtuberGamesEnabled({ env: { VD_RAVEN_VTUBER_GAMES: '0' }, packagedFeatures: { ravenVtuberGames: true } }),
  true,
  'packaged features enable even when env is 0',
);
assert.strictEqual(
  games.isRavenVtuberGamesEnabled({ env: {}, packagedFeatures: { ravenVtuberGames: false } }),
  false,
);

const tmpRepo = fs.mkdtempSync(path.join(os.tmpdir(), 'vd-raven-vtuber-'));
const featDir = path.join(tmpRepo, 'lib', 'raven-vtuber');
fs.mkdirSync(featDir, { recursive: true });
fs.writeFileSync(path.join(featDir, 'packaged-features.json'), JSON.stringify({ ravenVtuberGames: true }));
assert.strictEqual(
  games.isRavenVtuberGamesEnabled({ env: {}, repoRoot: tmpRepo }),
  true,
  'loadPackagedFeatures path used when env unset',
);

assert.strictEqual(games.shouldShowRavenGamesPanel(false, true), false);
assert.strictEqual(games.shouldShowRavenGamesPanel(true, undefined), false);
assert.strictEqual(games.shouldShowRavenGamesPanel(true, true), true);
assert.strictEqual(games.shouldShowRavenGamesPanel(true, false), false);

assert.strictEqual(games.isDndModeActiveFromStatus({ dndModeActive: true }), true);
assert.strictEqual(games.isDndModeActiveFromStatus({ isDndMode: true }), true);
assert.strictEqual(games.isDndModeActiveFromStatus({ enabled: true }), false);

assert.strictEqual(games.isWordGuessSessionActive({ active: true }), true);
assert.strictEqual(games.wordGuessRoundBusy({ wordGame: { status: 'active' } }), true);
assert.strictEqual(games.wordGuessRoundEnded({ wordGame: { status: 'revealed' } }), true);

const sanitized = games.publicWordGuessStatus({
  wordGame: { status: 'active', secretRevealed: 'hidden', topGuesses: [] },
});
assert.strictEqual(sanitized.wordGame.secretRevealed, null);

const revealed = games.publicWordGuessStatus({
  wordGame: { status: 'revealed', secretRevealed: 'apple', topGuesses: [] },
});
assert.strictEqual(revealed.wordGame.secretRevealed, 'apple');

assert.strictEqual(games.formatWordGuessTimer(125), '2:05');
assert.strictEqual(
  games.formatGameConflictMessage({ error: 'Overlay lock held by trivia' }),
  'Overlay lock held by trivia',
);

const candidates = games.triviaDiscoveryCandidates('http://localhost:3010');
assert.ok(candidates[0] === 'http://localhost:3010');
assert.ok(candidates.includes('http://localhost:3020'));

const pre = fs.readFileSync(path.join(__dirname, 'preload.js'), 'utf8');
assert.ok(pre.includes('loadPackagedFeatures'), 'preload reads packaged features file');

const script = fs.readFileSync(path.join(__dirname, 'public/script.js'), 'utf8');
assert.ok(script.includes('function applyRavenGamesPanelVisibility'), 'visibility helper in script');
assert.ok(script.includes("return 'http://localhost:3003'"), 'flag-off trivia stays on 3003');
assert.ok(script.includes('raven-games-panel') && script.includes('__VD_RAVEN_VTUBER_GAMES__'), 'show-all guard');

const triviaJs = fs.readFileSync(path.join(__dirname, 'public/raven-trivia-api.js'), 'utf8');
assert.ok(triviaJs.includes('LEGACY_TRIVIA_BASE'), 'renderer trivia discovery');
assert.ok(!triviaJs.includes('discoverTriviaApiBase'), 'no preload discover call');

const panelJs = fs.readFileSync(path.join(__dirname, 'public/raven-games-panel.js'), 'utf8');
assert.ok(panelJs.includes('3014'), 'controller discovery includes shifted port');
assert.ok(panelJs.includes('word-guess/health'), 'word guess API probe');

const html = fs.readFileSync(path.join(__dirname, 'public/index.html'), 'utf8');
assert.ok(html.includes('raven-games-word-guess-api-hint'));
assert.ok(html.includes('raven-trivia-api.js'));

console.log('✅ test-raven-games.js passed');