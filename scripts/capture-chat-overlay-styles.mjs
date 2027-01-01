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
    for (const c of el.querySelectorAll('.msg,.lettertiles span,.game-top>*,.header>*,.footer>*,h1,p,.ranks li,.text,.amount,.rank,.correct,.legend,.mg>*,.mg-choice,.mg-chip,.mg-row>*,.mg-fav>span,.mg-wrow span,.mg-versus>*,.game-bottom>*,.kicker,.cg-timer')) {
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
  for (const group of document.querySelectorAll('.mg,.mg-choices,.mg-chips,.mg-row,.mg-choice,.mg-list,.mg-team,.game.mg-on,.game.mg-on .game-top,.game.mg-on .game-main')) {
    const kids = [...group.children].filter((k) => vis(k) && k.tagName !== 'I');
    kids.forEach((k, i) => kids.slice(i + 1).forEach((o) => { if (hit(box(k), box(o))) issues.push(`${k.className || k.tagName} overlaps ${o.className || o.tagName}`); }));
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

if (!process.env.VD_GAMES_ONLY) {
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
}


// Other Chat Games and team modes: every style, live and revealed.
fs.mkdirSync(path.join(outDir, 'games'), { recursive: true });
await service.saveConfig({ roundWarningSec: 0, roundDurationSec: 60 });
const ctl = async (action, extra = {}) => {
  const r = await service.control({ action, ...extra });
  if (!r.success) throw new Error(`${action}: ${r.error}`);
  return r;
};
const host = service._gameHost;
const crowd = [['twitch', 'MoonlitMomo'], ['tiktok', 'PebblePop'], ['youtube', 'MapleMuffin'], ['twitch', 'CloverByte'], ['tiktok', 'NeonNoodle'], ['youtube', 'SunnySideSam'], ['twitch', 'PixelPine'], ['tiktok', 'TeaTime'], ['youtube', 'QuizFox']];
const crowdSay = async (texts) => { service.guessStream.resetLimits(); for (const [i, [p, u]] of crowd.entries()) await say(p, u, texts[i % texts.length]); };
const turn = async (i, text) => { service.guessStream.resetLimits(); await say(...crowd[i], text); host.control('next-turn'); };

// Reuse open pages so each state is checked live over the socket.
const views = [];
for (const style of styles) {
  for (const [route, width, height] of [['/chat-games-scene', 1920, 1080], ['/chat-games', 760, 640], ['/chat-games', 480, 720]]) {
    const page = await browser.newPage({ viewport: { width, height } });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    await page.goto(`http://127.0.0.1:${port}${route}?style=${style}&still=1`, { waitUntil: 'networkidle' });
    await page.addStyleTag({ content: 'html{background:linear-gradient(160deg,#343465,#172c40)}' });
    views.push({ page, style, route, width, height, errors });
  }
}
async function checkGame(phase, shotStyle) {
  const id = service.getStatus().games.active.id;
  await Promise.all(views.map(async (v) => {
    await v.page.waitForSelector(`.mg[data-game="${id}"]`, { state: "attached" });
    await v.page.waitForTimeout(150);
    const res = await v.page.evaluate(inspect);
    res.issues.push(...v.errors.splice(0));
    const shot = v.style === shotStyle && v.route === '/chat-games-scene' ? `games/${phase}` : null;
    if (shot) await v.page.screenshot({ path: path.join(outDir, `${shot}.png`) });
    if (process.env.VD_ALL_SHOTS && v.width === 760) await v.page.screenshot({ path: path.join(outDir, `games/all-${phase}-${v.style}.png`) });
    report.push({ phase, route: v.route, style: v.style, viewport: `${v.width}x${v.height}`, shot: shot && `${shot}.png`, ...res });
    console.log(phase, v.route, v.style, `${v.width}x${v.height}`, res.issues.length ? `ISSUES ${[...new Set(res.issues)].join('; ')}` : 'ok');
  }));
}
const chainWords = ['maple', 'eagle', 'ember', 'river', 'robin', 'nectar', 'rainbow', 'willow', 'window', 'walnut'];
const favs = ['blanket', 'blankets', 'hot cocoa', 'blanket', 'hot cocoa', 'fuzzy socks', 'a good book', 'candles', 'cookies'];
const games = [
  ['unscramble', { word: 'blanket', category: 'home' }, () => crowdSay(['blanket', 'banker', 'kettle'])],
  ['emoji-riddles', { emojis: '🌧️🐈🐕', answer: 'raining cats and dogs' }, () => crowdSay(['raining cats and dogs', 'pet shower'])],
  ['finish-sentence', { prompt: 'A stitch in time saves ____.', answer: 'nine' }, () => crowdSay(['nine', 'ten'])],
  ['save-the-candle', { word: 'lantern', category: 'home' }, async () => {
    await turn(0, 'n'); await turn(1, 'z'); await turn(2, 'e'); await turn(3, 'q');
    await say(...crowd[4], 't'); await say(...crowd[5], 't'); await say(...crowd[6], 'r');
  }],
  ['this-or-that', { a: 'Tea', b: 'Coffee' }, () => crowdSay(['1', 'coffee', 'tea', '2', '1'])],
  ['five-letter', { word: 'crane' }, async () => { await turn(0, 'slate'); await turn(1, 'trace'); await turn(2, 'crown'); }],
  ['trivia', { question: 'Which planet is known as the Red Planet?', choices: ['Venus', 'Mars', 'Jupiter', 'Saturn'], correctIndex: 1 }, () => crowdSay(['2', 'mars', '1', '3'])],
  ['chat-favorites', { prompt: 'Name something that makes a rainy day cozy' }, async () => {
    await crowdSay(favs); await ctl('favorites-build'); await ctl('favorites-vee-guesses', { guesses: ['blanket', 'fuzzy socks', 'umbrella'] });
  }],
  ['word-chain', { seed: 'stream' }, async () => { for (const [i, w] of chainWords.slice(0, 7).entries()) await turn(i, w); }],
  ['call-it', { prompt: 'Will Vee beat the boss on the first try?', outcomes: ['First try', 'Second try', 'Many tries'] }, async () => {
    await crowdSay(['1', '3', '3', '2']); await ctl('call-it-lock');
  }],
];
for (const [i, [gameId, opts, play]] of games.entries()) {
  await ctl('set-game', { gameId });
  await checkGame(`${gameId}-idle`);
  await ctl('game-start', opts);
  await play();
  await checkGame(gameId, styles[(i + 4) % 5]);
  if (gameId === 'call-it') await ctl('call-it-mark', { outcome: 2 });
  else await ctl('game-reveal');
  await checkGame(`${gameId}-revealed`);
}

await ctl('set-game', { gameId: 'finish-sentence' });
await ctl('game-start', { mode: 'free', prompt: 'The coziest rainy-day activity is ____.' });
await crowdSay(['baking cookies', 'reading under a blanket', 'napping with the cat', 'a long bath and a podcast', 'building a pillow fort']);
await ctl('finish-favorites', { favorites: svcPanel().responses.slice(0, 5).map((r) => r.id) });
function svcPanel() { return service.getPanelStatus().gamePanel; }
await checkGame('finish-free', 'cozy');

// Longest content in the banks.
const longest = (list, f) => list.reduce((a, b) => (f(b) > f(a) ? b : a));
const content = require('../lib/chat-games/content');
await ctl('set-game', { gameId: 'trivia' });
await ctl('game-start', longest(content.TRIVIA, (t) => t.question.length + t.choices.join('').length));
await checkGame('stress-trivia');
await ctl('set-game', { gameId: 'this-or-that' });
await ctl('game-start', longest(content.THIS_OR_THAT, (t) => t.a.length + t.b.length));
await checkGame('stress-this-or-that');
await ctl('set-game', { gameId: 'unscramble' });
await ctl('game-start', longest(content.UNSCRAMBLE_WORDS, (t) => t.word.length));
await checkGame('stress-unscramble');

const playHints = async () => {
  const h = host.getTestHints();
  await crowdSay([h.right[0], h.right[0], h.wrong[0], h.right[0], h.wrong[0], h.wrong[0], h.right[0]]);
};
await ctl('set-team-mode', { teamMode: 'platform-cup' });
for (let i = 0; i < 3; i += 1) { await ctl('game-start'); await playHints(); await ctl('game-reveal'); }
await ctl('game-start'); await playHints(); await ctl('game-reveal');
await checkGame('team-platform-cup', 'glow');
await ctl('set-team-mode', { teamMode: 'relay' });
await ctl('game-start', { seed: 'stream' });
await turn(0, 'maple'); await say(...crowd[3], 'eagle');
await checkGame('team-relay', 'arcade');
await ctl('set-team-mode', { teamMode: 'chat-vs-vee', rewardText: 'Vee wears the frog hat' });
await ctl('set-game', { gameId: 'trivia' });
await ctl('game-start'); await playHints(); await ctl('game-reveal');
await checkGame('team-chat-vs-vee', 'cards');
await ctl('set-team-mode', { teamMode: 'none' });
await ctl('set-game', { gameId: 'word-guess' });
await Promise.all(views.map(async (v) => { await v.page.waitForSelector('.game:not(.mg-on)'); await v.page.close(); }));

await browser.close();
await service.shutdown();

wss.clients.forEach((c) => c.terminate());
server.close();
fs.rmSync(tmp, { recursive: true, force: true });
fs.writeFileSync(path.join(outDir, 'style-shots.json'), JSON.stringify(report, null, 2));
process.exit(report.some((r) => r.issues.length) ? 1 : 0);
