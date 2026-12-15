/**
 * Real Electron screenshots for deck grid presets (3×4 vs 4×3).
 * Run: xvfb-run -a node tools/capture-deck-grid-electron.mjs
 */
import fs from 'fs';
import os from 'os';
import path from 'path';
import { fileURLToPath } from 'url';
import { createRequire } from 'module';
import { _electron as electron } from 'playwright';

const require = createRequire(import.meta.url);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(__dirname, '..');
const outDir = '/opt/cursor/artifacts';
const { seedDragTestUserData } = require('../lib/deck-e2e-seed.js');

fs.mkdirSync(outDir, { recursive: true });

const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vd-grid-cap-'));
seedDragTestUserData(userDataDir, { buttonCount: 20 });

async function applyPreset(page, presetId) {
  await page.evaluate((id) => {
    window.vdDeckGrid.setLayout(
      { mode: 'preset', presetId: id },
      { persist: false },
    );
    if (typeof window.computePagination === 'function') window.computePagination();
    if (typeof window.renderCurrentPage === 'function') window.renderCurrentPage();
  }, presetId);
  await page.waitForTimeout(600);
}

async function setQaLabel(page, title) {
  await page.evaluate((label) => {
    let el = document.getElementById('qa-deck-grid-label');
    if (!el) {
      el = document.createElement('div');
      el.id = 'qa-deck-grid-label';
      el.style.cssText =
        'position:fixed;top:10px;left:10px;z-index:100000;background:rgba(0,0,0,0.82);color:#7dff7d;padding:10px 14px;font:600 15px Roboto,sans-serif;border:2px solid #7dff7d;border-radius:6px;pointer-events:none;';
      document.body.appendChild(el);
    }
    const n = window.vdDeckGrid.getLayout();
    const grid = document.getElementById('sound-grid');
    el.textContent = `${label} — preset ${n.cols} cols × ${n.rows} rows`;
    if (grid) {
      grid.dataset.qaGridLabel = `${n.cols}x${n.rows}`;
    }
  }, title);
}

async function capturePreset(page, presetId, label, fileName) {
  await applyPreset(page, presetId);
  const toggle = page.locator('#toggle-drag-mode');
  if ((await toggle.getAttribute('aria-pressed')) === 'true') {
    await toggle.click();
    await page.waitForTimeout(200);
  }
  await setQaLabel(page, label);
  const dims = await page.evaluate(() => {
    const grid = document.getElementById('sound-grid');
    const n = window.vdDeckGrid.getLayout();
    const cards = grid
      ? Array.from(grid.querySelectorAll('.sound-card:not(#add-sound-card)')).slice(0, 12)
      : [];
    const positions = cards.map((c) => {
      const r = c.getBoundingClientRect();
      return { x: Math.round(r.x), y: Math.round(r.y) };
    });
    return {
      cols: n.cols,
      rows: n.rows,
      gridCols: grid?.dataset.gridCols,
      gridRows: grid?.dataset.gridRows,
      cssCols: grid ? getComputedStyle(grid).gridTemplateColumns : '',
      positions,
    };
  });
  const uniqX = [...new Set(dims.positions.map((p) => p.x))].sort((a, b) => a - b);
  const uniqY = [...new Set(dims.positions.map((p) => p.y))].sort((a, b) => a - b);
  if (Number(dims.cols) !== uniqX.length && uniqX.length >= Math.min(12, dims.cols)) {
    console.warn(`Column check for ${presetId}: expected ${dims.cols}, saw ${uniqX.length} x-positions`);
  }
  const outPath = path.join(outDir, fileName);
  const deck = page.locator('#deck-panel, main, body');
  await page.screenshot({
    path: outPath,
    fullPage: false,
    animations: 'disabled',
    timeout: 30000,
  });
  console.log(`Wrote ${outPath}`, dims);
  return { outPath, dims };
}

const electronPath = require('electron');
const electronApp = await electron.launch({
  executablePath: electronPath,
  args: [root, `--user-data-dir=${userDataDir}`, '--no-sandbox', '--disable-gpu'],
  env: {
    ...process.env,
    VD_LICENSE_PROVIDER: 'mock',
    ELECTRON_DISABLE_SECURITY_WARNINGS: '1',
  },
});

const page = await electronApp.firstWindow();
await page.setViewportSize({ width: 1280, height: 900 });
await page.waitForLoadState('domcontentloaded');
await page.waitForTimeout(2500);
await page.evaluate(() => {
  localStorage.setItem('vd-hide-welcome-twitch-popup', '1');
  document.getElementById('vd-twitch-conn-banner')?.remove();
});
await page.waitForSelector('.sound-card', { timeout: 60000 });
await page.waitForFunction(() => document.querySelectorAll('.sound-card').length >= 15);

const shots = [];
shots.push(
  await capturePreset(page, '3x4', 'VirtualDeck — 3×4 (3 wide × 4 tall)', 'qa-deck-grid-3x4-electron.png'),
);
shots.push(
  await capturePreset(page, '4x3', 'VirtualDeck — 4×3 (4 wide × 3 tall)', 'qa-deck-grid-4x3-electron.png'),
);

await electronApp.close();

const fourByThree = shots.find((s) => s.outPath.includes('4x3'));
if (fourByThree && Number(fourByThree.dims.cols) !== 4) {
  throw new Error(`4×3 screenshot has wrong column count: ${JSON.stringify(fourByThree.dims)}`);
}
const threeByFour = shots.find((s) => s.outPath.includes('3x4'));
if (threeByFour && Number(threeByFour.dims.cols) !== 3) {
  throw new Error(`3×4 screenshot has wrong column count: ${JSON.stringify(threeByFour.dims)}`);
}

console.log('Done.');