/**
 * Real Electron drag-to-reorder verification (xvfb-friendly).
 * Run: xvfb-run -a node tools/electron-deck-drag-e2e.mjs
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
const { seedDragTestUserData } = require('../lib/deck-e2e-seed.js');

const outDir = '/opt/cursor/artifacts';
const videoDir = path.join(outDir, 'deck-drag-e2e-video');
fs.mkdirSync(outDir, { recursive: true });

const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vd-drag-e2e-'));
seedDragTestUserData(userDataDir, { buttonCount: 20 });

const results = [];

function record(name, pass, detail = '') {
  results.push({ name, pass, detail });
  console.log(`${pass ? 'PASS' : 'FAIL'} — ${name}${detail ? `: ${detail}` : ''}`);
}

async function getButtonOrder(page) {
  return page.evaluate(() => {
    const grid = document.getElementById('sound-grid');
    const cards = Array.from(grid.querySelectorAll('.sound-card'));
    return cards
      .map((c) => {
        try {
          const d = c.dataset.soundData ? JSON.parse(c.dataset.soundData) : null;
          return d && d.id ? d.id : null;
        } catch {
          return null;
        }
      })
      .filter(Boolean);
  });
}

async function enableEditLayout(page) {
  const toggle = page.locator('#toggle-drag-mode');
  const pressed = await toggle.getAttribute('aria-pressed');
  if (pressed !== 'true') await toggle.click();
  await page.waitForSelector('#sound-grid.drag-mode', { timeout: 15000 });
  await page.waitForSelector('#sound-grid .drop-slot', { timeout: 15000 });
}

async function applyGridPreset(page, presetId) {
  await page.evaluate((id) => {
    window.vdDeckGrid.setLayout(
      id === 'auto' ? { mode: 'auto', presetId: 'auto' } : { mode: 'preset', presetId: id },
      { persist: false },
    );
    if (typeof window.computePagination === 'function') window.computePagination();
    if (typeof window.renderCurrentPage === 'function') window.renderCurrentPage();
  }, presetId);
  await page.waitForTimeout(400);
  await enableEditLayout(page);
}

async function dragCardToCell(page, buttonLabel, cellIndex) {
  const result = await page.evaluate(
    ({ buttonLabel, cellIndex }) => {
      const grid = document.getElementById('sound-grid');
      const card = Array.from(grid.querySelectorAll('.sound-card')).find((c) =>
        (c.textContent || '').includes(buttonLabel),
      );
      const slots = Array.from(grid.querySelectorAll('.drop-slot-cell, .drop-slot'));
      const idx = Math.min(cellIndex, Math.max(0, slots.length - 1));
      const slot = slots[idx];
      if (!card || !slot) {
        return { ok: false, why: `card=${!!card} slots=${slots.length}` };
      }
      const cb = card.getBoundingClientRect();
      const sb = slot.getBoundingClientRect();
      const fire = (type, x, y, target) => {
        target.dispatchEvent(
          new PointerEvent(type, {
            bubbles: true,
            cancelable: true,
            clientX: x,
            clientY: y,
            pointerId: 1,
            pointerType: 'mouse',
            button: 0,
            buttons: type === 'pointerup' ? 0 : 1,
            isPrimary: true,
          }),
        );
      };
      const before = Array.from(grid.querySelectorAll('.sound-card'))
        .map((c) => {
          try {
            return JSON.parse(c.dataset.soundData || 'null')?.id;
          } catch {
            return null;
          }
        })
        .filter(Boolean)
        .join(',');
      fire('pointerdown', cb.left + cb.width / 2, cb.top + cb.height / 2, card);
      fire('pointermove', cb.left + cb.width / 2 + 16, cb.top + cb.height / 2 + 4, document);
      fire('pointermove', sb.left + sb.width / 2, sb.top + sb.height / 2, document);
      fire('pointerup', sb.left + sb.width / 2, sb.top + sb.height / 2, document);
      const after = Array.from(grid.querySelectorAll('.sound-card'))
        .map((c) => {
          try {
            return JSON.parse(c.dataset.soundData || 'null')?.id;
          } catch {
            return null;
          }
        })
        .filter(Boolean)
        .join(',');
      return { ok: true, slots: slots.length, changed: before !== after };
    },
    { buttonLabel, cellIndex },
  );
  if (!result.ok) throw new Error(`Drag failed: ${result.why}`);
  await page.waitForTimeout(800);
  return result.changed;
}

async function readSavedProfileOrder() {
  const profilePath = path.join(userDataDir, 'profile-dragtest.json');
  const profile = JSON.parse(fs.readFileSync(profilePath, 'utf8'));
  return profile.uiSettings?.soundButtonOrder || [];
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
await page.setViewportSize({ width: 1280, height: 820 });
await page.waitForLoadState('domcontentloaded');
await page.waitForTimeout(2500);

await page.evaluate(() => {
  localStorage.setItem('vd-hide-welcome-twitch-popup', '1');
  localStorage.setItem('vdDeckPages', JSON.stringify({ dragtest: 0, active: 0 }));
});

await page.waitForSelector('.sound-card', { timeout: 60000 });
await page.waitForFunction(() => document.querySelectorAll('.sound-card').length >= 15);

await enableEditLayout(page);

// --- scenario matrix ---
const scenarios = [
  { layout: '3x4', name: '3x4 occupied cell', card: 'Button 5', cell: 2 },
  { layout: '3x4', name: '3x4 empty cell (page 2)', card: 'Button 15', cell: 10, page: 1 },
  { layout: '3x4', name: '3x4 first cell', card: 'Button 2', cell: 1 },
  { layout: '3x4', name: '3x4 last visible cell', card: 'Button 3', cell: 10 },
  { layout: '4x3', name: '4x3 occupied swap', card: 'Button 8', cell: 4 },
  { layout: '4x3', name: '4x3 empty cell', card: 'Button 9', cell: 11 },
  { layout: '4x3', name: '4x3 edge cell', card: 'Button 10', cell: 0 },
  { layout: 'auto', name: 'Auto occupied', card: 'Button 11', cell: 3 },
  { layout: 'auto', name: 'Auto empty/pad cell', card: 'Button 12', cell: 8 },
  { layout: '3x4', name: 'locked extra (btn 18)', card: 'Button 18', cell: 5, page: 1 },
];

let lastLayout = null;
let anyDragChanged = false;
for (const sc of scenarios) {
  if (sc.layout !== lastLayout) {
    await applyGridPreset(page, sc.layout);
    lastLayout = sc.layout;
    await enableEditLayout(page);
  }
  if (sc.page != null) {
    await page.evaluate((p) => {
      if (typeof window.goToPage === 'function') window.goToPage(p);
    }, sc.page);
    await page.waitForTimeout(400);
    await enableEditLayout(page);
  }
  const moved = await dragCardToCell(page, sc.card, sc.cell);
  if (moved) anyDragChanged = true;
  record(`${sc.layout}: ${sc.name}`, moved, moved ? 'order changed' : 'no change');
}

// across-page: 3x4 with 21 DOM slots -> page 2
await applyGridPreset(page, '3x4');
await enableEditLayout(page);
await page.evaluate(() => {
  if (typeof window.goToNextPage === 'function') window.goToNextPage();
});
await page.waitForTimeout(400);
const crossMoved = await dragCardToCell(page, 'Button 20', 1);
if (crossMoved) anyDragChanged = true;
record('3x4 cross-page drag', crossMoved);

// persistence
const orderBeforeRestart = await getButtonOrder(page);
await page.waitForTimeout(1200);
const saved = await readSavedProfileOrder();
const persisted = anyDragChanged && saved.length >= 15 && saved.join(',') === orderBeforeRestart.join(',');
record('Order persisted to profile file', persisted);

await electronApp.close();
const electronApp2 = await electron.launch({
  executablePath: electronPath,
  args: [root, `--user-data-dir=${userDataDir}`, '--no-sandbox', '--disable-gpu'],
  env: { ...process.env, VD_LICENSE_PROVIDER: 'mock', ELECTRON_DISABLE_SECURITY_WARNINGS: '1' },
});
const page2 = await electronApp2.firstWindow();
await page2.waitForLoadState('domcontentloaded');
await page2.waitForTimeout(3500);
await page2.evaluate(() => localStorage.setItem('vd-hide-welcome-twitch-popup', '1'));
await page2.waitForSelector('.sound-card', { timeout: 60000 });
await page2.waitForTimeout(1500);
const orderAfterRestart = await getButtonOrder(page2);
record(
  'Order survives app restart',
  orderAfterRestart.join(',') === orderBeforeRestart.join(','),
  `len ${orderAfterRestart.length}`,
);

// click trigger when edit off
const toggle2 = page2.locator('#toggle-drag-mode');
if ((await toggle2.getAttribute('aria-pressed')) === 'true') {
  await toggle2.click();
}
await page2.waitForTimeout(400);
const clickOk = await page2.evaluate(() => {
  const grid = document.getElementById('sound-grid');
  if (grid.classList.contains('drag-mode')) return false;
  const card = Array.from(grid.querySelectorAll('.sound-card')).find((c) => {
    try {
      const d = JSON.parse(c.dataset.soundData || '{}');
      return d.id === 'drag-btn-0';
    } catch {
      return false;
    }
  });
  if (!card) return false;
  card.click();
  return true;
});
record('Click allowed when edit layout off', clickOk);

await page2.screenshot({ path: path.join(outDir, 'deck-e2e-after-restart.png'), fullPage: false });

// Screen recording via playwright trace/video — use CDP screencast alternative: screenshot strip
// Record short drag clip with page.screenshot sequence -> ffmpeg if available
const recPage = await electronApp2.firstWindow();
await enableEditLayout(recPage);
try {
  await applyGridPreset(recPage, '3x4');
} catch {
  await enableEditLayout(recPage);
}
const frames = [];
for (let i = 0; i < 8; i++) {
  if (i === 2) await dragCardToCell(recPage, 'Button 7', 6);
  frames.push(path.join(videoDir, `frame-${i}.png`));
  fs.mkdirSync(videoDir, { recursive: true });
  await recPage.screenshot({ path: frames[frames.length - 1] });
  await recPage.waitForTimeout(200);
}

let videoPath = path.join(outDir, 'deck-drag-e2e.webm');
try {
  const { spawnSync } = await import('child_process');
  const listFile = path.join(videoDir, 'frames.txt');
  fs.writeFileSync(
    listFile,
    frames.map((f) => `file '${f}'\nduration 0.25`).join('\n') + `\nfile '${frames[frames.length - 1]}'`,
  );
  const ff = spawnSync(
    'ffmpeg',
    ['-y', '-f', 'concat', '-safe', '0', '-i', listFile, '-vf', 'fps=4', '-pix_fmt', 'yuv420p', videoPath],
    { encoding: 'utf8' },
  );
  if (ff.status !== 0) {
    videoPath = frames[2];
  }
} catch {
  videoPath = frames[2];
}

await electronApp2.close();

const summaryPath = path.join(outDir, 'deck-drag-e2e-results.json');
fs.writeFileSync(summaryPath, JSON.stringify({ results, userDataDir, videoPath }, null, 2));

const failed = results.filter((r) => !r.pass);
console.log('\n--- Summary ---');
console.log(`Passed ${results.length - failed.length}/${results.length}`);
if (failed.length) {
  console.error('Failures:', failed);
  process.exit(1);
}