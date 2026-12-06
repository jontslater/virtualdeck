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

function soundCards(names) {
  return names
    .map(
      (entry, i) => `<div class="sound-card" data-type="audio">
        <span class="sound-type">🎵</span>
        <div class="sound-name">${entry.name}</div>
        <span class="sound-hotkey">${entry.hotkey || `F${i + 1}`}</span>
      </div>`,
    )
    .join('');
}

const deckButtons = [
  { name: 'Raid Horn', hotkey: 'F1' },
  { name: 'Snow Bell', hotkey: 'F2' },
  { name: 'Cheer', hotkey: 'F3' },
  { name: 'Jingle', hotkey: 'F4' },
  { name: 'Ho Ho', hotkey: 'F5' },
  { name: 'Gift Drop', hotkey: 'F6' },
  { name: 'Frost Crack', hotkey: 'F7' },
  { name: 'Sleigh', hotkey: 'F8' },
];

/** Matches index.html: stats above main-content; grid + chat in a flex row. */
const deckMarkup = `
<div id="deck-capture" class="capture-shell">
  <div class="sound-controls">
    <button id="toggle-drag-mode" class="drag-toggle-btn unlocked" title="Toggle Drag Mode">🔓 Unlock</button>
    <span class="drag-status">Sound buttons are unlocked — drag to reorder</span>
    <div class="master-volume-control" id="master-volume-control">
      <button type="button" id="master-volume-mute" class="master-volume-mute-btn" aria-label="Mute">🔊</button>
      <label for="master-volume-input" class="master-volume-label">Master: <span id="master-volume-value">75%</span></label>
      <input type="range" id="master-volume-input" class="master-volume-slider" min="0" max="100" value="75" />
    </div>
  </div>
  <div id="twitch-stats-container">
    <div class="stats-grid">
      <div class="stat-item"><div class="stat-content"><div class="stat-label">Viewers</div><div class="stat-value">1,248</div></div></div>
      <div class="stat-item"><div class="stat-content"><div class="stat-label">Uptime</div><div class="stat-value">2h 14m</div></div></div>
      <div class="stat-item"><div class="stat-content"><div class="stat-label">Followers</div><div class="stat-value">+12</div></div></div>
    </div>
  </div>
  <div class="main-content">
    <div id="sound-grid">
      ${soundCards(deckButtons)}
    </div>
    <div id="twitch-chat-container">
      <div class="chat-header">
        <div class="chat-title-section">
          <span class="chat-title">Twitch Chat</span>
          <div class="status-indicator connected" title="Connected"></div>
        </div>
        <div class="chat-controls">
          <button class="toggle-chat-btn" aria-label="Toggle chat"><span class="material-icons">remove</span></button>
        </div>
      </div>
      <div id="twitch-chat-messages" class="chat-messages">
        <div><strong>FrostFan42:</strong> neon red buttons look sharp</div>
        <div><strong>MidnightElf:</strong> raid horn time</div>
        <div class="activity-message">New follower: PolarPaws</div>
      </div>
    </div>
  </div>
  <div id="pagination-controls" class="pagination-controls bottom-pagination">
    <button class="page-btn"><span class="material-icons">arrow_back</span></button>
    <span class="pagination-indicator">1 / 3</span>
    <button class="page-btn"><span class="material-icons">arrow_forward</span></button>
  </div>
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

const captureExtras = `
body { margin: 0; padding: 16px; background: var(--bg-primary); font-family: "Segoe UI", system-ui, sans-serif; }
.capture-shell { width: 100%; max-width: 1040px; margin: 0 auto; }
#twitch-stats-container { margin-bottom: 10px; }
#sound-grid { justify-content: flex-start !important; flex: 1 1 auto !important; min-width: 0 !important; }
#twitch-chat-container { height: 360px !important; flex-shrink: 0 !important; }
.chat-messages { flex: 1; overflow: auto; padding: 8px; min-height: 0; }
`;

function shell(body, extra = '') {
  return `<!DOCTYPE html>
<html data-theme="dark">
<head>
<meta charset="utf-8" />
<link href="https://fonts.googleapis.com/icon?family=Material+Icons" rel="stylesheet" />
<style>
${css}
${skinCssBlock(skin)}
${captureExtras}
${extra}
</style>
</head>
<body>${body}</body>
</html>`;
}

fs.mkdirSync(outDir, { recursive: true });

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1080, height: 900 } });

await page.setContent(shell(deckMarkup), { waitUntil: 'load' });
await page.locator('#deck-capture').screenshot({
  path: path.join(outDir, 'christmas-neon-deck.png'),
});

await page.setContent(
  shell(
    `<div id="buttons-closeup" class="capture-shell">
      <p class="closeup-label">Deck buttons — neon red outline &amp; glow</p>
      <div class="main-content closeup-row">
        <div id="sound-grid">${soundCards(deckButtons.slice(0, 4))}</div>
      </div>
    </div>`,
    `
.closeup-row { justify-content: center !important; padding: 24px 12px 32px !important; }
.closeup-label { color: var(--text-tertiary); font-size: 13px; font-weight: 600; letter-spacing: 0.04em; text-transform: uppercase; margin: 8px 0 0 4px; }
#buttons-closeup #sound-grid { flex: none !important; }
`,
  ),
  { waitUntil: 'load' },
);
await page.locator('.sound-card').nth(1).hover();
await page.locator('#buttons-closeup').screenshot({
  path: path.join(outDir, 'christmas-neon-sound-buttons-closeup.png'),
});

await page.setViewportSize({ width: 440, height: 380 });
await page.setContent(shell(chatOnlyMarkup), { waitUntil: 'load' });
await page.screenshot({
  path: path.join(outDir, 'christmas-neon-chat-panel.png'),
  fullPage: false,
});

await browser.close();
console.log(
  'Wrote christmas-neon-deck.png, christmas-neon-sound-buttons-closeup.png, christmas-neon-chat-panel.png to',
  outDir,
);