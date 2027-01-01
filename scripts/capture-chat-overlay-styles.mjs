import http from 'http';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { chromium } from 'playwright';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(__dirname, '..');
const outDir = process.env.VD_STYLE_SHOTS || '/opt/cursor/artifacts/chat-overlay-styles';
fs.mkdirSync(outDir, { recursive: true });

const mime = {
  '.html': 'text/html',
  '.js': 'application/javascript',
  '.css': 'text/css',
  '.svg': 'image/svg+xml',
  '.ttf': 'font/ttf',
};

function mapUrl(urlPath) {
  if (urlPath === '/chat-games-scene' || urlPath.startsWith('/chat-games-scene?')) {
    return path.join(root, 'overlays/chatGamesScene/index.html');
  }
  if (urlPath === '/chat-games-scene.js') return path.join(root, 'overlays/chatGamesScene/chat-games-scene.js');
  if (urlPath.startsWith('/chat-games-styles/')) {
    return path.join(root, 'overlays/chatGamesStyles', decodeURIComponent(urlPath.replace('/chat-games-styles/', '').split('?')[0]));
  }
  return null;
}

const server = http.createServer((req, res) => {
  const u = new URL(req.url, 'http://127.0.0.1');
  const file = mapUrl(u.pathname === '/chat-games-scene' ? '/chat-games-scene' : u.pathname);
  if (!file || !fs.existsSync(file)) {
    res.writeHead(404);
    res.end('not found ' + u.pathname);
    return;
  }
  const ext = path.extname(file);
  res.writeHead(200, { 'Content-Type': mime[ext] || 'application/octet-stream' });
  res.end(fs.readFileSync(file));
});

await new Promise((r) => server.listen(8791, '127.0.0.1', r));
const browser = await chromium.launch();
const styles = ['clean', 'cards', 'glow', 'arcade', 'cozy'];
const report = [];
for (const style of styles) {
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  await page.goto(`http://127.0.0.1:8791/chat-games-scene?style=${style}&demo=1`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(400);
  const shot = path.join(outDir, `style-${style}.png`);
  await page.screenshot({ path: shot, fullPage: false });
  // Clip / overlap checks: bounding boxes of key regions
  const boxes = await page.evaluate(() => {
    const pick = (sel) => {
      const el = document.querySelector(sel);
      if (!el || el.hidden) return null;
      const r = el.getBoundingClientRect();
      return { sel, x: r.x, y: r.y, w: r.width, h: r.height, right: r.right, bottom: r.bottom };
    };
    return {
      chat: pick('.chat'),
      game: pick('.game'),
      winner: pick('.winner'),
      viewport: { w: innerWidth, h: innerHeight },
    };
  });
  const issues = [];
  for (const key of ['chat', 'game', 'winner']) {
    const b = boxes[key];
    if (!b) continue;
    if (b.x < -1 || b.y < -1 || b.right > boxes.viewport.w + 1 || b.bottom > boxes.viewport.h + 1) {
      issues.push(`${key} clips viewport`);
    }
  }
  if (boxes.chat && boxes.game) {
    const a = boxes.chat, b = boxes.game;
    const overlap = !(a.right <= b.x || b.right <= a.x || a.bottom <= b.y || b.bottom <= a.y);
    // Chat and game intentionally share the 1920 canvas without overlap in mockups
    if (overlap) issues.push('chat overlaps game');
  }
  if (boxes.winner && boxes.game) {
    // Winner may sit over game area in mockups — allowed if fully inside viewport
  }
  report.push({ style, shot, boxes, issues });
  console.log(style, issues.length ? `ISSUES ${issues.join('; ')}` : 'ok', shot);
  await page.close();
}
await browser.close();
server.close();
fs.writeFileSync(path.join(outDir, 'style-shots.json'), JSON.stringify(report, null, 2));
if (report.some((r) => r.issues.length)) process.exit(1);
