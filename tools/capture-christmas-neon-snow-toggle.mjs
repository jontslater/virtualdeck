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

function snowControlMarkup({ visible, checked = true }) {
  if (!visible) return '';
  return `<div id="christmas-neon-snow-control" class="christmas-neon-snow-control">
    <label class="christmas-neon-snow-label" for="christmas-neon-snow-toggle">
      <input type="checkbox" id="christmas-neon-snow-toggle" ${checked ? 'checked' : ''} />
      <span class="christmas-neon-snow-text">Falling snow</span>
    </label>
  </div>`;
}

function deckContainerInner({ showSnowToggle = false, snowChecked = true } = {}) {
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
    <button id="toggle-drag-mode" class="drag-toggle-btn unlocked">🔓 Unlock</button>
    <span class="drag-status">Sound buttons are unlocked — drag to reorder</span>
    ${snowControlMarkup({ visible: showSnowToggle, checked: snowChecked })}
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

function pageHtml({ skinData = null, bodyInner, snowOff = false }) {
  const htmlClass = snowOff ? ' class="vd-christmas-neon-snow-off"' : '';
  return `<!DOCTYPE html>
<html data-theme="dark"${htmlClass}>
<head>
<meta charset="utf-8" />
<link href="https://fonts.googleapis.com/icon?family=Material+Icons" rel="stylesheet" />
<link href="https://fonts.googleapis.com/css2?family=Roboto:wght@400;700&display=swap" rel="stylesheet" />
<style>${baseCss}${skinCssBlock(skinData)}</style>
</head>
<body>${bodyInner}</body>
</html>`;
}

async function snowLayerVisible(page) {
  return page.evaluate(() => {
    const style = getComputedStyle(document.body, '::before');
    const hidden =
      style.display === 'none' ||
      style.visibility === 'hidden' ||
      style.opacity === '0' ||
      style.content === 'none' ||
      style.content === 'normal';
    return !hidden && style.content && style.content !== 'none';
  });
}

fs.mkdirSync(outDir, { recursive: true });

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: VIEWPORT });

const neonOnHtml = pageHtml({
  skinData: neonSkin,
  bodyInner: `<div class="container">${deckContainerInner({ showSnowToggle: true, snowChecked: true })}</div>`,
});
await page.setContent(neonOnHtml, { waitUntil: 'load' });
await page.waitForTimeout(400);
const snowOnVisible = await snowLayerVisible(page);
if (!snowOnVisible) {
  throw new Error('Expected falling snow layer visible when toggle is ON');
}
const toggleOnNeon = await page.locator('#christmas-neon-snow-control').isVisible();
if (!toggleOnNeon) {
  throw new Error('Expected snow toggle visible on Christmas Neon skin');
}
await page.screenshot({
  path: path.join(outDir, 'christmas-neon-snow-toggle-on.png'),
  fullPage: false,
});

const defaultHtml = pageHtml({
  bodyInner: `<div class="container">${deckContainerInner({ showSnowToggle: false })}</div>`,
});
await page.setContent(defaultHtml, { waitUntil: 'load' });
await page.waitForTimeout(200);
const toggleOnDefault = await page.locator('#christmas-neon-snow-control').count();
if (toggleOnDefault !== 0) {
  throw new Error('Default skin capture must not render snow toggle markup');
}
await page.screenshot({
  path: path.join(outDir, 'christmas-neon-snow-toggle-absent-default.png'),
  fullPage: false,
});

const neonOffHtml = pageHtml({
  skinData: neonSkin,
  snowOff: true,
  bodyInner: `<div class="container">${deckContainerInner({ showSnowToggle: true, snowChecked: false })}</div>`,
});
await page.setContent(neonOffHtml, { waitUntil: 'load' });
await page.waitForTimeout(400);
const snowOffHidden = await snowLayerVisible(page);
if (snowOffHidden) {
  throw new Error('Expected falling snow hidden when toggle is OFF (vd-christmas-neon-snow-off)');
}
await page.screenshot({
  path: path.join(outDir, 'christmas-neon-snow-off.png'),
  fullPage: false,
});

await browser.close();

console.log(
  'Wrote christmas-neon-snow-toggle-on.png, christmas-neon-snow-toggle-absent-default.png, christmas-neon-snow-off.png to',
  outDir,
);