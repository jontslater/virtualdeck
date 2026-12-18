'use strict';

/**
 * Renders the Word Guess overlay in a Winner state for Jonathan's review.
 * Output: /opt/cursor/artifacts/word-guess-winner.png
 */

const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');
const { chromium } = require('playwright');

const ROOT = path.join(__dirname, '..');
const OUT = '/opt/cursor/artifacts/word-guess-winner.png';
const CSS = fs.readFileSync(
  path.join(ROOT, 'overlays/chatGamesOverlay/chat-games-overlay.css'),
  'utf8',
);

const HTML = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Word Guess Overlay — Winner</title>
  <style>${CSS}</style>
  <style>
    html, body { background: #0a1018; }
    #cg-stage { height: auto; min-height: 720px; }
  </style>
</head>
<body>
  <div id="cg-stage">
    <header class="cg-header">
      <div class="cg-brand">Word Guess</div>
      <div class="cg-header-meta">
        <div class="cg-timer">1:42</div>
        <div class="cg-round-status">Winner</div>
      </div>
    </header>

    <section class="cg-word-panel" aria-label="Word Guess">
      <p class="cg-sub"></p>
      <ol class="cg-guess-list">
        <li>
          <span class="cg-rank">#1</span>
          <span class="cg-word">banana</span>
          <span class="cg-meta">PixelPanda<span class="cg-badge twitch">twitch</span></span>
        </li>
        <li>
          <span class="cg-rank">#4</span>
          <span class="cg-word">mango</span>
          <span class="cg-meta">TeaLive<span class="cg-badge tiktok">tiktok</span></span>
        </li>
        <li>
          <span class="cg-rank">#12</span>
          <span class="cg-word">fruit</span>
          <span class="cg-meta">NightOwl<span class="cg-badge twitch">twitch</span></span>
        </li>
        <li>
          <span class="cg-rank">#28</span>
          <span class="cg-word">yellow</span>
          <span class="cg-meta">StreamKiwi<span class="cg-badge tiktok">tiktok</span></span>
        </li>
      </ol>
      <div class="cg-winner" role="status">
        <span class="cg-win-label">Winner</span>
        <span class="cg-win-name">PixelPanda<span class="cg-badge twitch">twitch</span></span>
        <span class="cg-win-word">banana</span>
      </div>
    </section>

    <section class="cg-leaderboard-panel" aria-label="Leaderboard">
      <h2 class="cg-heading">Leaderboard</h2>
      <ol class="cg-leaderboard-list">
        <li>
          <span class="cg-rank">#1</span>
          <span class="cg-word">PixelPanda<span class="cg-badge twitch">twitch</span></span>
          <span class="cg-wins">3 wins</span>
        </li>
        <li>
          <span class="cg-rank">#2</span>
          <span class="cg-word">TeaLive<span class="cg-badge tiktok">tiktok</span></span>
          <span class="cg-wins">2 wins</span>
        </li>
        <li>
          <span class="cg-rank">#3</span>
          <span class="cg-word">NightOwl<span class="cg-badge twitch">twitch</span></span>
          <span class="cg-wins">1 win</span>
        </li>
      </ol>
    </section>
  </div>
</body>
</html>`;

async function main() {
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  const tmpHtml = path.join(osTmp(), 'word-guess-winner-preview.html');
  fs.writeFileSync(tmpHtml, HTML, 'utf8');

  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({
    viewport: { width: 560, height: 900 },
    deviceScaleFactor: 2,
  });
  await page.goto(pathToFileURL(tmpHtml).href, { waitUntil: 'networkidle' });
  await page.waitForTimeout(400);
  const stage = page.locator('#cg-stage');
  await stage.screenshot({ path: OUT, type: 'png' });
  await browser.close();
  try {
    fs.unlinkSync(tmpHtml);
  } catch {
    /* ignore */
  }
  console.log('Wrote', OUT);
}

function osTmp() {
  return require('os').tmpdir();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
