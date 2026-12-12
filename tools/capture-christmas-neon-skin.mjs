import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { chromium } from 'playwright';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(__dirname, '..');
const outDir = '/opt/cursor/artifacts';
const VIEWPORT = { width: 1920, height: 1080 };

const neonSkin = JSON.parse(
  fs.readFileSync(path.join(root, 'skins/christmas-neon.json'), 'utf8'),
);
const baseCss = fs.readFileSync(path.join(root, 'public/styles.css'), 'utf8');

function skinCssBlock(skinData) {
  if (!skinData) return '';
  let cssContent = '';
  if (skinData.variables) {
    cssContent += ':root {\n';
    for (const [key, value] of Object.entries(skinData.variables)) {
      const varName = key.startsWith('--') ? key : `--${key}`;
      cssContent += `  ${varName}: ${value};\n`;
    }
    cssContent += '}\n';
  }
  if (skinData.css) cssContent += skinData.css;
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

const deckButtons = [
  'Raid Horn',
  'Snow Bell',
  'Cheer',
  'Jingle',
  'Ho Ho',
  'Gift Drop',
  'Frost',
  'Sleigh',
  'Candy',
  'Chime',
  'Polar',
  'Star',
].map((name, i) => ({ name, hotkey: `F${i + 1}` }));

function soundCardMarkup(entry) {
  return `<div class="sound-card" data-type="audio">
    <span class="sound-type">audio</span>
    <div class="sound-name">${entry.name}</div>
    <span class="sound-hotkey">${entry.hotkey}</span>
  </div>`;
}

function soundCards(list = deckButtons) {
  return list.map((entry) => soundCardMarkup(entry)).join('');
}

function chatMessages() {
  return `
      <div><strong>FrostFan42:</strong> neon red buttons look sharp</div>
      <div><strong>MidnightElf:</strong> raid horn time</div>
      <div class="activity-message">New follower: PolarPaws</div>
      <div><strong>BlueGlow:</strong> spacing matches the default deck</div>`;
}

/** Matches public/index.html deck region (no layout overrides in capture CSS). */
function deckContainerInner({ unlocked = true } = {}) {
  const lockBtn = unlocked
    ? '<button id="toggle-drag-mode" class="drag-toggle-btn unlocked">🔓 Unlock</button>'
    : '<button id="toggle-drag-mode" class="drag-toggle-btn">🔒 Lock</button>';
  const lockStatus = unlocked
    ? 'Sound buttons are unlocked — drag to reorder'
    : 'Sound buttons are locked';

  return `
  <div id="twitch-stats-container">
    <div class="stats-grid">
      <div class="stat-item"><div class="stat-content"><div class="stat-label">Viewers</div><div class="stat-value">1,248</div></div></div>
      <div class="stat-item"><div class="stat-content"><div class="stat-label">Followers</div><div class="stat-value">+12</div></div></div>
      <div class="stat-item"><div class="stat-content"><div class="stat-label">Subscribers</div><div class="stat-value">84</div></div></div>
      <div class="stat-item"><div class="stat-content"><div class="stat-label">Sub Points</div><div class="stat-value">420</div></div></div>
    </div>
  </div>
  <div id="sound-controls" class="sound-controls">
    ${lockBtn}
    <span class="drag-status">${lockStatus}</span>
    <div class="master-volume-control" id="master-volume-control">
      <button type="button" id="master-volume-mute" class="master-volume-mute-btn" aria-label="Mute">🔊</button>
      <label for="master-volume-input" class="master-volume-label">Master: <span id="master-volume-value">75%</span></label>
      <input type="range" id="master-volume-input" class="master-volume-slider" min="0" max="100" value="75" />
    </div>
  </div>
  <div class="main-content">
    <div id="sound-grid">${soundCards()}</div>
    <div id="twitch-chat-container">
      <div class="chat-resize-handle" id="chat-resize-handle" title="Drag right to expand chat"></div>
      <div class="chat-header">
        <div class="chat-title-section">
          <span class="chat-title">Twitch Chat</span>
          <div id="chat-status-indicator" class="status-indicator connected"></div>
        </div>
        <div class="chat-controls">
          <button id="toggle-chat" class="toggle-chat-btn" aria-label="Toggle chat">
            <span class="material-icons">remove</span>
          </button>
        </div>
      </div>
      <div id="twitch-chat-messages" class="chat-messages">${chatMessages()}</div>
    </div>
  </div>
  <div id="pagination-controls" class="pagination-controls bottom-pagination">
    <button id="page-prev" class="page-btn"><span class="material-icons">arrow_back</span></button>
    <span id="pagination-indicator" class="pagination-indicator">1 / 3</span>
    <button id="page-next" class="page-btn"><span class="material-icons">arrow_forward</span></button>
  </div>`;
}

function pageHtml({ skinData = null, bodyInner }) {
  return `<!DOCTYPE html>
<html data-theme="dark">
<head>
<meta charset="utf-8" />
<link href="https://fonts.googleapis.com/icon?family=Material+Icons" rel="stylesheet" />
<link href="https://fonts.googleapis.com/css2?family=Roboto:wght@400;700&display=swap" rel="stylesheet" />
<style>${baseCss}${skinCssBlock(skinData)}</style>
</head>
<body>${bodyInner}</body>
</html>`;
}

fs.mkdirSync(outDir, { recursive: true });

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: VIEWPORT });

await page.setContent(
  pageHtml({
    skinData: neonSkin,
    bodyInner: `<div class="container">${deckContainerInner({ unlocked: true })}</div>`,
  }),
  { waitUntil: 'load' },
);
await page.screenshot({
  path: path.join(outDir, 'christmas-neon-deck.png'),
  fullPage: false,
});

await page.setContent(
  pageHtml({
    skinData: neonSkin,
    bodyInner: `<div class="container">
      <p class="capture-caption">Sound buttons — neon red outline</p>
      <div class="main-content"><div id="sound-grid">${soundCards(deckButtons.slice(0, 4))}</div></div>
    </div>`,
  }),
  { waitUntil: 'load' },
);
await page.addStyleTag({
  content: `.capture-caption{color:var(--text-tertiary);font:600 13px Roboto,sans-serif;letter-spacing:.04em;text-transform:uppercase;margin:20px 0 12px 4px}`,
});
await page.locator('.sound-card').nth(1).hover();
const gridBox = await page.locator('#sound-grid').boundingBox();
await page.screenshot({
  path: path.join(outDir, 'christmas-neon-sound-buttons-closeup.png'),
  clip: {
    x: Math.max(0, gridBox.x - 28),
    y: Math.max(0, gridBox.y - 56),
    width: Math.min(VIEWPORT.width, gridBox.width + 56),
    height: Math.min(VIEWPORT.height, gridBox.height + 80),
  },
});

const deckInner = deckContainerInner({ unlocked: true });
const defaultFrameHtml = pageHtml({
  bodyInner: `<div class="container">${deckInner}</div>`,
});
const neonFrameHtml = pageHtml({
  skinData: neonSkin,
  bodyInner: `<div class="container">${deckInner}</div>`,
});

await page.setContent(
  `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8" />
<style>
body{margin:0;background:#06080c;font-family:Roboto,sans-serif;}
.compare-grid{display:grid;grid-template-columns:1fr 1fr;gap:14px;padding:10px 12px;box-sizing:border-box;width:100%;}
h2{font-size:13px;font-weight:600;color:#9aa8c7;margin:0 0 6px 6px;text-transform:uppercase;letter-spacing:.05em;}
iframe.compare-frame{width:100%;height:960px;border:0;background:#0a0e14;border-radius:6px;}
</style>
</head>
<body>
<div class="compare-grid">
  <div><h2>Default (dark)</h2><iframe id="frame-default" class="compare-frame" title="Default dark theme"></iframe></div>
  <div><h2>Christmas (Neon)</h2><iframe id="frame-neon" class="compare-frame" title="Christmas Neon skin"></iframe></div>
</div>
</body>
</html>`,
  { waitUntil: 'load' },
);
await page.evaluate(
  ({ defaultFrameHtml, neonFrameHtml }) => {
    document.getElementById('frame-default').srcdoc = defaultFrameHtml;
    document.getElementById('frame-neon').srcdoc = neonFrameHtml;
  },
  { defaultFrameHtml, neonFrameHtml },
);
await page.waitForTimeout(600);
await page.screenshot({
  path: path.join(outDir, 'christmas-neon-vs-default-spacing.png'),
  fullPage: false,
});

await browser.close();

const videoBrowser = await chromium.launch();
const videoContext = await videoBrowser.newContext({
  viewport: VIEWPORT,
  recordVideo: { dir: outDir, size: VIEWPORT },
});
const videoPage = await videoContext.newPage();
const videoHtml = pageHtml({
  skinData: neonSkin,
  bodyInner: `<div class="container">${deckContainerInner({ unlocked: true })}</div>`,
});
await videoPage.setContent(videoHtml, { waitUntil: 'load' });
await videoPage.waitForTimeout(6500);
const recorded = videoPage.video();
await videoContext.close();
const snowVideoPath = path.join(outDir, 'christmas-neon-snow.webm');
if (recorded) {
  await recorded.saveAs(snowVideoPath);
}
await videoBrowser.close();

console.log(
  'Wrote christmas-neon-deck.png, christmas-neon-sound-buttons-closeup.png, christmas-neon-vs-default-spacing.png, christmas-neon-snow.webm to',
  outDir,
);