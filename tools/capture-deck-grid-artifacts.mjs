import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { chromium } from 'playwright';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(__dirname, '..');
const outDir = '/opt/cursor/artifacts';

const css = fs.readFileSync(path.join(root, 'public/styles.css'), 'utf8');

function shell(body) {
  return `<!DOCTYPE html>
<html data-theme="dark">
<head>
<meta charset="utf-8" />
<style>
:root {
  --bg-primary: #1a1a2e;
  --bg-secondary: #16213e;
  --bg-tertiary: #0f3460;
  --bg-quinary: #1e2a45;
  --text-primary: #eaeaea;
  --text-secondary: #a8b2c1;
  --text-tertiary: #8a93a6;
  --border-primary: #2a3550;
  --border-secondary: #3a4660;
  --card-size: 92px;
  --card-gap: 10px;
  --hover-bg: #243352;
}
body { margin: 0; background: #12121c; font-family: Segoe UI, sans-serif; padding: 24px; color: var(--text-primary); }
${css}
.mock-wrap { max-width: 520px; margin: 0 auto; }
h1 { font-size: 15px; margin: 0 0 12px; font-weight: 600; }
#preferences-modal { display: flex !important; position: static; align-items: stretch; justify-content: center; background: transparent; }
#preferences-modal.hidden { display: flex !important; }
.preferences-modal-content { max-height: none; }
</style>
<script src="../public/deck-grid-layout.js"></script>
</head>
<body>${body}</body>
</html>`;
}

function makeCards(count, start = 1) {
  let html = '<div id="add-sound-card" class="sound-card add-card"><div class="add-icon">+</div><div class="add-text">Add</div></div>';
  for (let i = 0; i < count; i++) {
    const n = start + i;
    html += `<div class="sound-card" data-index="${i + 1}"><div class="sound-name">Btn ${n}</div></div>`;
  }
  return html;
}

function applyGridJs(rows, cols) {
  return `
<script>
document.addEventListener('DOMContentLoaded', () => {
  const grid = document.getElementById('sound-grid');
  grid.classList.add('deck-grid-fixed');
  grid.style.gridTemplateColumns = 'repeat(${cols}, var(--card-size))';
  grid.style.gridTemplateRows = 'repeat(${rows}, minmax(var(--card-size), auto))';
});
</script>`;
}

const preferencesSnippet = fs.readFileSync(path.join(root, 'public/index.html'), 'utf8');
const prefStart = preferencesSnippet.indexOf('id="deck-grid-preferences-section"');
const prefEnd = preferencesSnippet.indexOf('id="deck-layout-preferences-section"', prefStart);
const prefBlock = preferencesSnippet.slice(
  preferencesSnippet.lastIndexOf('<div class="preferences-section"', prefStart),
  prefEnd,
);

fs.mkdirSync(outDir, { recursive: true });

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 900, height: 700 } });

// 3x4 layout
await page.setContent(
  shell(
    `<div class="mock-wrap"><h1>Deck — 3×4 (3 wide × 4 tall)</h1><div id="sound-grid" class="deck-grid-fixed">${makeCards(11)}</div>${applyGridJs(4, 3)}</div>`,
  ),
  { waitUntil: 'load' },
);
await page.screenshot({ path: path.join(outDir, 'deck-grid-3x4.png') });

// 4x3 layout (4 columns wide × 3 rows tall — 12 cells)
await page.setContent(
  shell(
    `<div class="mock-wrap"><h1>Deck — 4×3 (4 wide × 3 tall)</h1><div id="sound-grid" class="deck-grid-fixed">${makeCards(11)}</div>${applyGridJs(3, 4)}</div>`,
  ),
  { waitUntil: 'load' },
);
await page.screenshot({ path: path.join(outDir, 'deck-grid-4x3.png') });

// Mid-drag with drop indicators
await page.setContent(
  shell(
    `<div class="mock-wrap"><h1>Edit layout — drop indicators</h1>
    <p class="drag-status">Edit layout — drag buttons to reorder (empty cells and other pages supported)</p>
    <div id="sound-grid" class="drag-mode deck-grid-fixed" style="position:relative;min-height:320px;">
      ${makeCards(7)}
      <div class="drop-slot drop-slot-cell slot-active" style="position:absolute;left:106px;top:0;width:92px;height:92px;"></div>
      <div class="drop-slot drop-slot-cell" style="position:absolute;left:208px;top:0;width:92px;height:92px;"></div>
      <div class="drop-slot drop-slot-cell" style="position:absolute;left:0;top:102px;width:92px;height:92px;"></div>
    </div>
    ${applyGridJs(3, 4)}
    <div class="drag-ghost sound-card" style="position:fixed;left:280px;top:120px;width:92px;height:92px;z-index:9999;"><div class="sound-name">Btn 3</div></div>
    </div>`,
  ),
  { waitUntil: 'load' },
);
await page.screenshot({ path: path.join(outDir, 'deck-grid-mid-drag.png') });

// Grid settings UI
await page.setContent(
  shell(
    `<div id="preferences-modal">
      <div class="modal-content preferences-modal-content">
        <div class="modal-header"><h2>Preferences</h2></div>
        <div class="preferences-content">${prefBlock}
        <script src="../public/deck-grid-layout.js"></script>
        <script>
          const sel = document.getElementById('deck-grid-preset');
          sel.innerHTML = '';
          Object.entries(window.vdDeckGridLayout.DECK_GRID_PRESETS).forEach(([id, meta]) => {
            const o = document.createElement('option');
            o.value = id; o.textContent = meta.label; sel.appendChild(o);
          });
          sel.value = '3x4';
          document.getElementById('deck-grid-overflow-message').textContent =
            'This grid shows 12 cells per page (3×4). You have 18 deck buttons plus Add — extras stay on additional pages and are not removed (2 pages).';
          document.getElementById('deck-grid-overflow-message').classList.remove('hidden');
        </script>
        </div>
      </div>
    </div>`,
  ),
  { waitUntil: 'load' },
);
await page.screenshot({ path: path.join(outDir, 'deck-grid-settings-ui.png'), fullPage: true });

await browser.close();
console.log('Wrote deck grid screenshots to', outDir);