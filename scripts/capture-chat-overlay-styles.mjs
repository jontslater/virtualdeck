// Drives the real Chat Games service over WebSocket and checks every overlay style for clipping and overlap.
// VD_STYLE_SHOTS=dir  VD_STYLE_BACKDROP=optional HTML file whose .bg/.scene-front/.vignette sit behind the overlay.
import http from 'http';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { createRequire } from 'module';
import { fileURLToPath } from 'url';
import { chromium } from 'playwright';

const require = createRequire(import.meta.url);
const WebSocket = require('ws');
const { createChatGamesService } = require('../lib/chat-games/service');
const { getEdition } = require('../lib/edition');

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const outDir = process.env.VD_STYLE_SHOTS || path.join(os.tmpdir(), 'chat-overlay-styles');
fs.mkdirSync(outDir, { recursive: true });
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'cg-shots-'));

const mime = { '.html': 'text/html', '.js': 'application/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.ttf': 'font/ttf', '.woff2': 'font/woff2' };
const routes = {
  '/chat-games-scene': 'chatGamesScene/index.html',
  '/chat-games-scene.js': 'chatGamesScene/chat-games-scene.js',
  '/chat-games': 'chatGamesOverlay/index.html',
  '/chat-games-overlay.js': 'chatGamesOverlay/chat-games-overlay.js',
  '/chat-games-overlay.css': 'chatGamesOverlay/chat-games-overlay.css',
  '/combined-chat': 'combinedChatOverlay/index.html',
  '/combined-chat-overlay.js': 'combinedChatOverlay/combined-chat-overlay.js',
  '/combined-chat-overlay.css': 'combinedChatOverlay/combined-chat-overlay.css',
  '/leaderboard': 'leaderboardOverlay/index.html',
  '/leaderboard-overlay.js': 'leaderboardOverlay/leaderboard-overlay.js',
  '/leaderboard-overlay.css': 'leaderboardOverlay/leaderboard-overlay.css',
};
const server = http.createServer((req, res) => {
  const p = new URL(req.url, 'http://x').pathname;
  const rel = routes[p] || (p.startsWith('/chat-games-styles/') ? `chatGamesStyles/${p.slice(19)}` : null);
  const file = rel && path.join(root, 'overlays', rel);
  if (!file || !fs.existsSync(file)) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'Content-Type': mime[path.extname(file)] || 'application/octet-stream' });
  res.end(fs.readFileSync(file));
});
const wss = new WebSocket.Server({ server });
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const port = server.address().port;

const ranks = { lighthouse: 1, ocean: 184, tide: 42, waves: 17, harbor: 3, beacon: 5, coast: 9, shore: 11, ship: 20, sailor: 25, sea: 30, rock: 50, lamp: 60 };
const service = createChatGamesService({
  configPath: path.join(tmp, 'c.json'),
  getOverlayClients: () => wss.clients,
  getOverlayPort: () => port,
  overlayBrand: getEdition().chatOverlayBrand,
  prepareRoundRanks: async () => ({ ok: true, ranks, method: 'test', source: 'test' }),
  rankGuessRemote: async () => ({ rank: 99 }),
});
wss.on('connection', (ws) => service.getOverlayInitMessages().forEach((m) => ws.send(JSON.stringify(m))));
await service.saveConfig({ enabled: true });
const say = (platform, user, message, gift) => service._ingestChat({ platform, user, displayName: user, message, gift });

let backdrop = '<style>html{background:linear-gradient(160deg,#343465,#172c40)}</style>';
if (process.env.VD_STYLE_BACKDROP) {
  const src = fs.readFileSync(process.env.VD_STYLE_BACKDROP, 'utf8');
  const css = src.match(/<style>([\s\S]*?)<\/style>/)[1].split('\n').filter((l) => /^\.(bg|scene-front|vignette)/.test(l)).join('\n');
  const body = src.split('<body>')[1].split('<section class="chat">')[0];
  backdrop = `<style>${css}</style>${body}`;
}

const browser = await chromium.launch();
const styles = ['clean', 'cards', 'glow', 'arcade', 'cozy'];
const report = [];

function inspect() {
  const issues = [];
  const vis = (el) => el && el.getClientRects().length > 0;
  const box = (el) => el.getBoundingClientRect();
  const hit = (a, b) => a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1;
  const regions = [...document.querySelectorAll('.chat,.game,.winner,.arcade-note,#lb-stage')].filter(vis);
  regions.forEach((el, i) => {
    const r = box(el);
    if (r.left < -1 || r.top < -1 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1) issues.push(`${el.className || el.id} leaves viewport`);
    regions.slice(i + 1).forEach((o) => { if (hit(r, box(o))) issues.push(`${el.className} overlaps ${o.className}`); });
    for (const c of el.querySelectorAll('.msg,.lettertiles span,.game-top>*,.header>*,.footer>*,h1,p,.ranks li,.text,.amount,.rank,.correct,.legend')) {
      if (!vis(c)) continue;
      const b = box(c);
      if (b.left < r.left - 2 || b.right > r.right + 2 || b.top < r.top - 2 || b.bottom > r.bottom + 2) issues.push(`${c.className || c.tagName} escapes ${el.className}`);
      if (c.scrollWidth > c.clientWidth + 2 && c.clientWidth > 0 && !c.classList.contains('msg')) issues.push(`${c.className || c.tagName} overflows: ${c.textContent.slice(0, 30)}`);
    }
  });
  for (const m of document.querySelectorAll('.msg.win')) {
    const c = m.querySelector('.correct');
    const range = document.createRange();
    range.selectNodeContents(m.querySelector('.text'));
    if (vis(c) && hit(box(c), range.getBoundingClientRect())) issues.push('correct tag overlaps text');
  }
  if (!regions.length) issues.push('nothing rendered');
  return { issues, messages: document.querySelectorAll('.msg').length, winner: document.querySelector('.winner h1')?.textContent || null };
}

async function check(phase, route, style, [width, height], shotName) {
  const page = await browser.newPage({ viewport: { width, height } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('response', (r) => { if (r.status() >= 400) errors.push(`${r.status()} ${r.url()}`); });
  await page.goto(`http://127.0.0.1:${port}${route}?style=${style}&still=1`, { waitUntil: 'networkidle' });
  await page.evaluate((html) => {
    const d = document.createElement('div');
    d.style.cssText = 'position:fixed;inset:0;z-index:-1;overflow:hidden';
    d.innerHTML = html;
    document.body.prepend(d);
    document.documentElement.style.background = '#1b1d3a';
  }, backdrop);
  await page.waitForTimeout(250);
  const res = await page.evaluate(inspect);
  res.issues.push(...errors);
  if (shotName) await page.screenshot({ path: path.join(outDir, `${shotName}.png`) });
  await page.close();
  report.push({ phase, route, style, viewport: `${width}x${height}`, shot: shotName ? `${shotName}.png` : null, ...res });
  console.log(phase, route, style, `${width}x${height}`, res.issues.length ? `ISSUES ${[...new Set(res.issues)].join('; ')}` : 'ok');
}

async function all(phase, shots) {
  await Promise.all(styles.map(async (s) => {
    await check(phase, '/chat-games-scene', s, [1920, 1080], shots ? `${shots}${s}` : null);
    await check(phase, '/chat-games', s, [760, 640], shots ? `extra/word-${phase}-${s}` : null);
    await check(phase, '/chat-games', s, [480, 720]);
    await check(phase, '/combined-chat', s, [420, 720], phase === 'won' ? `extra/chat-${s}` : null);
    if (phase === 'won') await check(phase, '/leaderboard', s, [420, 640], `extra/board-${s}`);
  }));
}
fs.mkdirSync(path.join(outDir, 'extra'), { recursive: true });

await all('idle');
for (let i = 0; i < 4; i += 1) await service.control({ action: 'word-start', secretWord: 'lighthouse' });
await say('twitch', 'MoonlitMomo', 'Hey Vee! Ready to play?');
await say('tiktok', 'PebblePop', 'ocean');
await say('youtube', 'SunnySideSam', "Love these word games! Here's a snack, Vee.", { type: 'superchat', amount: 5, currency: 'USD' });
await say('twitch', 'CloverByte', 'tide');
await say('tiktok', 'NeonNoodle', 'waves');
await say('youtube', 'MapleMuffin', 'harbor');
await all('active', 'extra/active-');
await say('youtube', 'YTFan', 'lighthouse');
await say('twitch', 'PixelPine', 'gg! I was so close to getting it');
await all('won', 'style-');

// Live picker change reaches an open overlay without a pinned style.
const live = await browser.newPage({ viewport: { width: 1280, height: 720 } });
await live.goto(`http://127.0.0.1:${port}/chat-games-scene`);
await live.waitForSelector('body[data-style=clean] .winner h1');
await service.saveConfig({ overlayStyle: 'cozy' });
await live.waitForSelector('body[data-style=cozy] .star');
await live.close();

await service.control({ action: 'word-start', secretWord: 'internationalization' });
for (const [i, w] of ['beacon', 'coast', 'shore', 'ship', 'sailor', 'sea', 'rock', 'lamp'].entries()) await say('twitch', `VeryLongUsernameNumber${i}`, w);
await say('tiktok', 'Chatty', 'This is a much longer chat message that has to wrap across several lines without breaking the layout of any style at all.');
await all('stress-active');
await say('tiktok', 'ExtraordinarilyLongName99', 'internationalization');
await all('stress-won');


// Mini-game overlays across styles (one active game each, still=1 layout check).
fs.mkdirSync(path.join(outDir, 'games'), { recursive: true });
const miniGames = [
  ['unscramble', { word: 'blanket', category: 'home' }],
  ['emoji-riddles', { emojis: '🌧️🐈🐕', answer: 'raining cats and dogs' }],
  ['finish-sentence', { prompt: 'A stitch in time saves ____', answer: 'nine' }],
  ['save-the-candle', { word: 'lantern', candle: 6 }],
  ['this-or-that', { a: 'Tea', b: 'Coffee' }],
  ['five-letter', { word: 'crane' }],
  ['trivia', { question: 'How many legs does a spider usually have?', choices: ['6','8','4','10'], correctIndex: 1 }],
  ['chat-favorites', { prompt: 'Name something cozy' }],
  ['word-chain', { seed: 'stream', goal: 15 }],
  ['call-it', { prompt: 'Will it rain?', outcomes: ['Yes', 'No', 'Maybe'] }],
];
for (const [gameId, opts] of miniGames) {
  await service.control({ action: 'set-game', gameId });
  await service.control({ action: 'game-start', ...opts });
  if (gameId === 'chat-favorites') {
    await say('twitch', 'CozyCam', 'blanket');
    await say('tiktok', 'TeaTime', 'cocoa');
    await say('youtube', 'WarmWave', 'blanket');
    await service.control({ action: 'favorites-build' });
  } else if (gameId === 'five-letter') {
    await say('twitch', 'TileFan', 'trace');
  } else if (gameId === 'this-or-that') {
    await say('twitch', 'Voter1', '1');
    await say('tiktok', 'Voter2', 'Coffee');
  } else if (gameId === 'word-chain') {
    await say('twitch', 'Linker', 'maple');
  } else if (gameId === 'save-the-candle') {
    await say('twitch', 'Candle1', 'l');
  }
  // One screenshot style per game for the report; layout-check all five styles.
  for (const style of styles) {
    const shot = style === 'cozy' ? `games/${gameId}-${style}` : null;
    await check(`mini-${gameId}`, '/chat-games-scene', style, [1920, 1080], shot);
    await check(`mini-${gameId}`, '/chat-games', style, [760, 640], null);
  }
  await service.control({ action: 'game-end' });
}

await browser.close();
await service.shutdown();

wss.clients.forEach((c) => c.terminate());
server.close();
fs.rmSync(tmp, { recursive: true, force: true });
fs.writeFileSync(path.join(outDir, 'style-shots.json'), JSON.stringify(report, null, 2));
process.exit(report.some((r) => r.issues.length) ? 1 : 0);
