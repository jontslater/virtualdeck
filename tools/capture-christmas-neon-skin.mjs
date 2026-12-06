import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { chromium } from 'playwright';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(__dirname, '..');
const outDir = '/opt/cursor/artifacts';

const skin = JSON.parse(
  fs.readFileSync(path.join(root, 'skins/christmas-neon.json'), 'utf8'),
);
const css = fs.readFileSync(path.join(root, 'public/styles.css'), 'utf8');

function skinCssBlock(skinData) {
  let cssContent = '';
  if (skinData.variables) {
    cssContent += ':root {\n';
    for (const [key, value] of Object.entries(skinData.variables)) {
      const varName = key.startsWith('--') ? key : `--${key}`;
      cssContent += `  ${varName}: ${value};\n`;
    }
    cssContent += '}\n';
  }
  if (skinData.css) {
    cssContent += skinData.css;
  }
  if (skinData.components) {
    for (const [selector, styles] of Object.entries(skinData.components)) {
      cssContent += `${selector} {\n`;
      for (const [property, value] of Object.entries(styles)) {
        cssContent += `  ${property}: ${value};\n`;
      }
      cssContent += '}\n';
    }
  }
  return cssContent;
}

const deckMarkup = `
<div class="sound-controls">
  <button id="toggle-drag-mode" class="drag-toggle-btn" title="Toggle Drag Mode">🔒 Lock</button>
  <span class="drag-status">Sound buttons are locked</span>
  <div class="master-volume-control" id="master-volume-control">
    <button type="button" id="master-volume-mute" class="master-volume-mute-btn" aria-label="Mute">🔊</button>
    <label for="master-volume-input" class="master-volume-label">Master: <span id="master-volume-value">75%</span></label>
    <input type="range" id="master-volume-input" class="master-volume-slider" min="0" max="100" value="75" />
  </div>
</div>
<div class="main-content">
  <div id="twitch-stats-container">
    <div class="stats-grid">
      <div class="stat-item"><div class="stat-content"><div class="stat-label">Viewers</div><div class="stat-value">1,248</div></div></div>
      <div class="stat-item"><div class="stat-content"><div class="stat-label">Uptime</div><div class="stat-value">2h 14m</div></div></div>
      <div class="stat-item"><div class="stat-content"><div class="stat-label">Followers</div><div class="stat-value">+12</div></div></div>
    </div>
  </div>
  <div id="sound-grid" style="display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px;margin-top:14px;max-width:620px;">
    ${['Raid Horn', 'Snow Bell', 'Cheer', 'Jingle'].map(
      (name, i) => `<div class="sound-card" data-type="audio">
        <span class="sound-type">🎵</span>
        <div class="sound-name">${name}</div>
        <span class="sound-hotkey">F${i + 1}</span>
      </div>`,
    ).join('')}
    ${['Ho Ho', 'Gift', 'Frost', 'Add +'].map(
      (name, i) => `<div class="sound-card" data-type="audio">
        <span class="sound-type">🎵</span>
        <div class="sound-name">${name}</div>
        <span class="sound-hotkey">${i === 3 ? '' : `Ctrl+${i + 1}`}</span>
      </div>`,
    ).join('')}
  </div>
  <div id="twitch-chat-container" style="margin-top:16px;max-width:360px;">
    <div class="chat-header">
      <div class="chat-title-section">
        <span class="chat-title">Twitch Chat</span>
        <div class="status-indicator connected" title="Connected"></div>
      </div>
      <div class="chat-controls">
        <button class="toggle-chat-btn" aria-label="Toggle chat"><span class="material-icons">remove</span></button>
      </div>
    </div>
    <div id="twitch-chat-messages" class="chat-messages" style="height:180px;padding:8px;overflow:auto;">
      <div><strong>FrostFan42:</strong> loving the neon deck tonight ❄️</div>
      <div><strong>MidnightElf:</strong> that raid horn is crisp</div>
      <div class="activity-message">New follower: PolarPaws — welcome!</div>
      <div><strong>BlueGlow:</strong> chat panel green outline is *chef kiss*</div>
    </div>
  </div>
</div>
<div id="pagination-controls" class="pagination-controls bottom-pagination" style="margin-top:12px;">
  <button class="page-btn"><span class="material-icons">arrow_back</span></button>
  <span class="pagination-indicator">1 / 3</span>
  <button class="page-btn"><span class="material-icons">arrow_forward</span></button>
</div>
`;

const chatOnlyMarkup = `
<div class="main-content" style="min-height:280px;max-width:400px;">
  <div id="twitch-chat-container">
    <div class="chat-header">
      <div class="chat-title-section">
        <span class="chat-title">Twitch Chat</span>
        <div class="status-indicator connected"></div>
      </div>
      <div class="chat-controls">
        <button class="toggle-chat-btn"><span class="material-icons">remove</span></button>
      </div>
    </div>
    <div id="twitch-chat-messages" class="chat-messages" style="height:220px;padding:10px;overflow:auto;">
      <div><strong>SnowDaySam:</strong> minimal dark mode looks clean</div>
      <div><strong>NeonRudolph:</strong> red buttons pop against the void</div>
      <div class="activity-message">Cheer reward redeemed: Jingle overlay</div>
      <div><strong>IceCrystal:</strong> frost accent is subtle, nice</div>
    </div>
  </div>
</div>
`;

function shell(body) {
  return `<!DOCTYPE html>
<html data-theme="dark">
<head>
<meta charset="utf-8" />
<link href="https://fonts.googleapis.com/icon?family=Material+Icons" rel="stylesheet" />
<style>
${css}
${skinCssBlock(skin)}
body { margin: 0; padding: 20px; background: var(--bg-primary); font-family: "Segoe UI", system-ui, sans-serif; }
#stats-grid, .stats-grid { display: flex; gap: 10px; flex-wrap: wrap; }
</style>
</head>
<body>${body}</body>
</html>`;
}

fs.mkdirSync(outDir, { recursive: true });

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 920, height: 720 } });

await page.setContent(shell(deckMarkup), { waitUntil: 'load' });
await page.screenshot({
  path: path.join(outDir, 'christmas-neon-deck.png'),
  fullPage: false,
});

await page.setViewportSize({ width: 440, height: 380 });
await page.setContent(shell(chatOnlyMarkup), { waitUntil: 'load' });
await page.screenshot({
  path: path.join(outDir, 'christmas-neon-chat-panel.png'),
  fullPage: false,
});

await browser.close();
console.log('Wrote christmas-neon-deck.png and christmas-neon-chat-panel.png to', outDir);