#!/usr/bin/env node
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const games = require('./lib/raven-games');

assert.strictEqual(games.isRavenVtuberGamesEnabled({ env: { VD_RAVEN_VTUBER_GAMES: '1' } }), true);
assert.strictEqual(games.isRavenVtuberGamesEnabled({ env: { VD_RAVEN_VTUBER_GAMES: '0' } }), false);
assert.strictEqual(
  games.isRavenVtuberGamesEnabled({ packagedFeatures: { ravenVtuberGames: true } }),
  true,
);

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

const wgUrls = games.overlayUrlsForGame('wordGuess', 'http://localhost:3011');
assert.ok(wgUrls.game.includes('/overlay/word-guess'));
assert.ok(wgUrls.leaderboard.includes('leaderboard'));

const html = fs.readFileSync(path.join(__dirname, 'public/index.html'), 'utf8');
const panelJs = fs.readFileSync(path.join(__dirname, 'public/raven-games-panel.js'), 'utf8');
const pre = fs.readFileSync(path.join(__dirname, 'preload.js'), 'utf8');

assert.ok(html.includes('id="raven-games-panel"'), 'games panel in HTML');
assert.ok(html.includes('toggle-raven-games-panel'), 'visibility toggle checkbox');
assert.ok(html.includes('menu-look-raven-games'), 'Look menu entry');
assert.ok(html.includes('raven-games-word-guess-start'), 'word guess start control');
assert.ok(pre.includes('__VD_RAVEN_VTUBER_GAMES__'), 'preload exposes flag');
assert.ok(panelJs.includes('publicWordGuessStatus'), 'panel hides secret while active');

assert.ok(fs.readFileSync(path.join(__dirname, 'prepare-build.js'), 'utf8').includes('VD_RAVEN_VTUBER_GAMES'));

console.log('✅ test-raven-games.js passed');