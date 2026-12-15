/**
 * Real Electron smooth drag: 25fps Playwright window screenshots while stepping pointer moves.
 * Usage: xvfb-run -a node tools/record-deck-drag-smooth.mjs
 */
import fs from 'fs';
import os from 'os';
import path from 'path';
import { spawnSync } from 'child_process';
import { createRequire } from 'module';
import { fileURLToPath } from 'url';
import { _electron as electron } from 'playwright';

const require = createRequire(import.meta.url);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(__dirname, '..');
const outDir = '/opt/cursor/artifacts';
const frameDir = path.join(outDir, 'deck-drag-smooth-frames');
const verifyDir = path.join(outDir, 'deck-drag-motion-frames');

const { seedDragTestUserData } = require('../lib/deck-e2e-seed.js');
const { PNG } = require('pngjs');

fs.mkdirSync(outDir, { recursive: true });
fs.mkdirSync(frameDir, { recursive: true });
fs.mkdirSync(verifyDir, { recursive: true });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const FPS = 25;
const FRAME_MS = 1000 / FPS;

const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vd-smooth-rec-'));
seedDragTestUserData(userDataDir, { buttonCount: 20 });

const videoPath = path.join(outDir, 'deck-drag-electron-smooth.mp4');
const videoWebm = path.join(outDir, 'deck-drag-electron-smooth.webm');

let frameIndex = 0;

async function snap(page) {
  const name = path.join(frameDir, `frame-${String(frameIndex++).padStart(5, '0')}.png`);
  await page.screenshot({ path: name, animations: 'disabled' });
  await sleep(FRAME_MS);
}

async function holdFrames(page, count) {
  for (let i = 0; i < count; i++) await snap(page);
}

async function dismissTwitchWelcome(page) {
  await page.addInitScript(() => {
    try {
      localStorage.setItem('vd-hide-welcome-twitch-popup', '1');
      localStorage.setItem('vd_hide_twitch_banner', '1');
    } catch {
      // ignore
    }
  });
  await page.evaluate(() => {
    localStorage.setItem('vd-hide-welcome-twitch-popup', '1');
    localStorage.setItem('vd_hide_twitch_banner', '1');
    document.getElementById('vd-twitch-conn-banner')?.remove();
  });
  const popup = page.locator('#first-run-twitch-popup');
  if (await popup.isVisible({ timeout: 1200 }).catch(() => false)) {
    await page.locator('#welcome-popup-dismiss').click();
  }
  await page.evaluate(() => {
    const p = document.getElementById('first-run-twitch-popup');
    if (p) {
      p.classList.add('hidden');
      p.style.display = 'none';
    }
  });
}

async function enableEditLayout(page) {
  const toggle = page.locator('#toggle-drag-mode');
  if ((await toggle.getAttribute('aria-pressed')) !== 'true') await toggle.click();
  await page.waitForSelector('#sound-grid.drag-mode');
  await page.waitForSelector('#sound-grid .drop-slot-cell, #sound-grid .drop-slot');
}

async function applyPreset(page, presetId) {
  await page.evaluate((id) => {
    window.vdDeckGrid.setLayout(
      id === 'auto' ? { mode: 'auto', presetId: 'auto' } : { mode: 'preset', presetId: id },
      { persist: true },
    );
    if (typeof window.computePagination === 'function') window.computePagination();
    if (typeof window.renderCurrentPage === 'function') window.renderCurrentPage();
  }, presetId);
  await sleep(400);
  await enableEditLayout(page);
}

async function setArtifactLabel(page, text) {
  await page.evaluate((text) => {
    let el = document.getElementById('vd-artifact-label');
    if (!el) {
      el = document.createElement('div');
      el.id = 'vd-artifact-label';
      el.style.cssText =
        'position:fixed;top:72px;left:16px;z-index:99999;padding:8px 12px;background:rgba(0,0,0,0.75);color:#fff;font:600 14px Segoe UI,sans-serif;border-radius:8px;pointer-events:none;';
      document.body.appendChild(el);
    }
    el.textContent = text;
  }, text);
}

async function getDragCoords(page, buttonLabel, cellIndex) {
  return page.evaluate(
    ({ buttonLabel, cellIndex }) => {
      const grid = document.getElementById('sound-grid');
      const card = Array.from(grid.querySelectorAll('.sound-card')).find((c) =>
        (c.textContent || '').includes(buttonLabel),
      );
      const slots = Array.from(grid.querySelectorAll('.drop-slot-cell, .drop-slot'));
      const idx = Math.min(cellIndex, slots.length - 1);
      const slot = slots[idx];
      const cb = card.getBoundingClientRect();
      const sb = slot.getBoundingClientRect();
      return {
        x0: cb.left + cb.width / 2,
        y0: cb.top + cb.height / 2,
        x1: sb.left + sb.width / 2,
        y1: sb.top + sb.height / 2,
      };
    },
    { buttonLabel, cellIndex },
  );
}

async function smoothDrag(page, buttonLabel, cellIndex, durationMs = 1500) {
  const { x0, y0, x1, y1 } = await getDragCoords(page, buttonLabel, cellIndex);
  const card = page.locator('.sound-card').filter({ hasText: buttonLabel }).first();
  const cardBox = await card.boundingBox();
  const sx = cardBox.x + cardBox.width / 2;
  const sy = cardBox.y + cardBox.height / 2;

  await page.evaluate(
    ({ sx, sy, label }) => {
      const card = Array.from(document.querySelectorAll('.sound-card')).find((c) =>
        (c.textContent || '').includes(label),
      );
      card.dispatchEvent(
        new PointerEvent('pointerdown', {
          bubbles: true,
          cancelable: true,
          clientX: sx,
          clientY: sy,
          pointerId: 1,
          pointerType: 'mouse',
          button: 0,
          buttons: 1,
          isPrimary: true,
        }),
      );
    },
    { sx, sy, label: buttonLabel },
  );

  const steps = Math.round(durationMs / FRAME_MS);
  let midGhost = false;
  let midSlot = false;
  let midFramePath = null;

  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const x = x0 + (x1 - x0) * t;
    const y = y0 + (y1 - y0) * t;
    await page.evaluate(({ x, y }) => {
      document.dispatchEvent(
        new PointerEvent('pointermove', {
          bubbles: true,
          cancelable: true,
          clientX: x,
          clientY: y,
          pointerId: 1,
          pointerType: 'mouse',
          button: 0,
          buttons: 1,
          isPrimary: true,
        }),
      );
    }, { x, y });
    if (i === Math.floor(steps / 2)) {
      const mid = await page.evaluate(() => ({
        ghost: !!document.querySelector('.drag-ghost'),
        slotActive: !!document.querySelector('.drop-slot.slot-active'),
        ghostLeft: document.querySelector('.drag-ghost')?.style?.left,
      }));
      midGhost = mid.ghost;
      midSlot = mid.slotActive;
      midFramePath = path.join(verifyDir, `mid-drag-${buttonLabel.replace(/\s+/g, '-')}.png`);
      await page.screenshot({ path: midFramePath });
    }
    await snap(page);
  }

  await page.evaluate(({ x1, y1 }) => {
    document.dispatchEvent(
      new PointerEvent('pointerup', {
        bubbles: true,
        cancelable: true,
        clientX: x1,
        clientY: y1,
        pointerId: 1,
        pointerType: 'mouse',
        button: 0,
        buttons: 0,
        isPrimary: true,
      }),
    );
  }, { x1, y1 });
  await snap(page);
  await snap(page);
  return { midGhost, midSlot, midFramePath };
}

function pngDiffRatio(pathA, pathB) {
  const a = PNG.sync.read(fs.readFileSync(pathA));
  const b = PNG.sync.read(fs.readFileSync(pathB));
  if (a.width !== b.width || a.height !== b.height) return 1;
  let diff = 0;
  const n = a.width * a.height;
  for (let i = 0; i < n; i++) {
    const pa = i * 4;
    if (
      Math.abs(a.data[pa] - b.data[pa]) +
        Math.abs(a.data[pa + 1] - b.data[pa + 1]) +
        Math.abs(a.data[pa + 2] - b.data[pa + 2]) >
      25
    ) {
      diff++;
    }
  }
  return diff / n;
}

function encodeVideo() {
  const pattern = path.join(frameDir, 'frame-%05d.png');
  spawnSync(
    'ffmpeg',
    [
      '-y',
      '-framerate',
      String(FPS),
      '-i',
      pattern,
      '-c:v',
      'libx264',
      '-preset',
      'fast',
      '-pix_fmt',
      'yuv420p',
      videoPath,
    ],
    { stdio: 'ignore' },
  );
  spawnSync(
    'ffmpeg',
    ['-y', '-i', videoPath, '-c:v', 'libvpx-vp9', '-b:v', '2M', videoWebm],
    { stdio: 'ignore' },
  );
}

const electronPath = require('electron');
let electronApp = await electron.launch({
  executablePath: electronPath,
  args: [root, `--user-data-dir=${userDataDir}`, '--no-sandbox', '--disable-gpu'],
  env: { ...process.env, VD_LICENSE_PROVIDER: 'mock' },
});

let page = await electronApp.firstWindow();
await page.setViewportSize({ width: 1280, height: 820 });
await page.waitForLoadState('domcontentloaded');
await sleep(2000);
await dismissTwitchWelcome(page);
await page.waitForSelector('.sound-card', { timeout: 60000 });
await sleep(500);

frameIndex = 0;
for (const f of fs.readdirSync(frameDir)) fs.unlinkSync(path.join(frameDir, f));

await enableEditLayout(page);
await setArtifactLabel(page, 'Edit layout ON — Auto grid');
await holdFrames(page, 30);

const drag1 = await smoothDrag(page, 'Button 7', 4, 1600);
await holdFrames(page, 15);

await applyPreset(page, '3x4');
await setArtifactLabel(page, 'Preset: 3×4 (3 wide × 4 tall)');
await holdFrames(page, 15);
const drag2 = await smoothDrag(page, 'Button 5', 8, 1500);
await holdFrames(page, 15);

const orderBeforeClose = await page.evaluate(() =>
  Array.from(document.querySelectorAll('.sound-card'))
    .map((c) => {
      try {
        return JSON.parse(c.dataset.soundData || 'null')?.id;
      } catch {
        return null;
      }
    })
    .filter(Boolean)
    .join(','),
);

await setArtifactLabel(page, 'Reloading app…');
await holdFrames(page, 12);
await electronApp.close();
await sleep(300);

electronApp = await electron.launch({
  executablePath: electronPath,
  args: [root, `--user-data-dir=${userDataDir}`, '--no-sandbox', '--disable-gpu'],
  env: { ...process.env, VD_LICENSE_PROVIDER: 'mock' },
});
page = await electronApp.firstWindow();
await page.setViewportSize({ width: 1280, height: 820 });
await page.waitForLoadState('domcontentloaded');
await sleep(2000);
await dismissTwitchWelcome(page);
await page.waitForSelector('.sound-card');
await setArtifactLabel(page, 'After restart — order persisted');
await holdFrames(page, 90);
const orderAfterRestart = await page.evaluate(() =>
  Array.from(document.querySelectorAll('.sound-card'))
    .map((c) => {
      try {
        return JSON.parse(c.dataset.soundData || 'null')?.id;
      } catch {
        return null;
      }
    })
    .filter(Boolean)
    .join(','),
);
await electronApp.close();

encodeVideo();

// Preset stills with on-screen labels
for (const preset of [
  { id: '3x4', label: '3×4 (12-key: 3 wide × 4 tall)', file: 'deck-electron-preset-3x4-labeled.png' },
  { id: '4x3', label: '4×3 (4 wide × 3 tall)', file: 'deck-electron-preset-4x3-labeled.png' },
]) {
  const app = await electron.launch({
    executablePath: electronPath,
    args: [root, `--user-data-dir=${userDataDir}`, '--no-sandbox', '--disable-gpu'],
    env: { ...process.env, VD_LICENSE_PROVIDER: 'mock' },
  });
  const p = await app.firstWindow();
  await p.setViewportSize({ width: 1280, height: 820 });
  await p.waitForLoadState('domcontentloaded');
  await sleep(1500);
  await dismissTwitchWelcome(p);
  await p.waitForSelector('.sound-card');
  await p.evaluate((id) => {
    window.vdDeckGrid.setLayout({ mode: 'preset', presetId: id }, { persist: false });
    if (typeof window.computePagination === 'function') window.computePagination();
    if (typeof window.renderCurrentPage === 'function') window.renderCurrentPage();
  }, preset.id);
  await sleep(400);
  await setArtifactLabel(p, `Preset: ${preset.label}`);
  await p.screenshot({ path: path.join(outDir, preset.file) });
  await app.close();
}

// Motion check on captured frame sequence during first drag
const frames = fs
  .readdirSync(frameDir)
  .filter((f) => f.endsWith('.png'))
  .sort();
let maxAdjacent = 0;
let dragSpanDiff = 0;
const dragStart = frames.findIndex((f) => parseInt(f.match(/frame-(\d+)/)?.[1] || '0', 10) > 15);
if (frames.length > 20) {
  for (let i = Math.max(1, dragStart); i < Math.min(frames.length - 1, dragStart + 50); i++) {
    const r = pngDiffRatio(path.join(frameDir, frames[i - 1]), path.join(frameDir, frames[i]));
    if (r > maxAdjacent) maxAdjacent = r;
  }
  if (dragStart + 40 < frames.length) {
    dragSpanDiff = pngDiffRatio(
      path.join(frameDir, frames[dragStart + 5]),
      path.join(frameDir, frames[dragStart + 35]),
    );
  }
}

let midMotion = 0;
if (drag1.midFramePath && fs.existsSync(drag1.midFramePath)) {
  const startF = path.join(frameDir, frames[dragStart + 2] || frames[10]);
  if (fs.existsSync(startF)) midMotion = pngDiffRatio(startF, drag1.midFramePath);
}

const report = {
  videoPath,
  videoWebm,
  frameCount: frames.length,
  durationSec: frames.length / FPS,
  drag1,
  drag2,
  orderPersisted: orderBeforeClose === orderAfterRestart,
  maxAdjacentFrameDiff: maxAdjacent,
  dragSpanDiff,
  midVsStartDiff: midMotion,
  screenshots: [
    path.join(outDir, 'deck-electron-preset-3x4-labeled.png'),
    path.join(outDir, 'deck-electron-preset-4x3-labeled.png'),
  ],
  verifyDir,
};

const motionOk =
  frames.length >= FPS * 10 &&
  drag1.midGhost &&
  drag2.midGhost &&
  drag2.midSlot &&
  (maxAdjacent > 0.004 || dragSpanDiff > 0.01 || midMotion > 0.01);

console.log(JSON.stringify(report, null, 2));
if (!motionOk || !report.orderPersisted) {
  console.error('Motion/persistence verification failed', { motionOk, orderPersisted: report.orderPersisted });
  process.exit(1);
}
console.log('OK — smooth recording verified');