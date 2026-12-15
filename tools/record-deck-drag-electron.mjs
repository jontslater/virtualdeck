/** Capture real-Electron drag screenshots + short webm for PR artifacts. */
import fs from 'fs';
import os from 'os';
import path from 'path';
import { createRequire } from 'module';
import { spawnSync } from 'child_process';
import { _electron as electron } from 'playwright';

const require = createRequire(import.meta.url);
import { fileURLToPath } from 'url';
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(__dirname, '..');
const outDir = '/opt/cursor/artifacts';
const frameDir = path.join(outDir, 'deck-drag-electron-frames');
const { seedDragTestUserData } = require('../lib/deck-e2e-seed.js');

fs.mkdirSync(frameDir, { recursive: true });

const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vd-drag-rec-'));
seedDragTestUserData(userDataDir, { buttonCount: 20 });

async function drag(page, label, cell) {
  await page.evaluate(
    ({ label, cell }) => {
      const grid = document.getElementById('sound-grid');
      const card = Array.from(grid.querySelectorAll('.sound-card')).find((c) =>
        (c.textContent || '').includes(label),
      );
      const slot = grid.querySelectorAll('.drop-slot-cell')[cell];
      const cb = card.getBoundingClientRect();
      const sb = slot.getBoundingClientRect();
      const fire = (type, x, y, target) =>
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
      fire('pointerdown', cb.left + cb.width / 2, cb.top + cb.height / 2, card);
      fire('pointermove', sb.left + sb.width / 2, sb.top + sb.height / 2, document);
      fire('pointerup', sb.left + sb.width / 2, sb.top + sb.height / 2, document);
    },
    { label, cell },
  );
  await page.waitForTimeout(500);
}

const electronPath = require('electron');
const app = await electron.launch({
  executablePath: electronPath,
  args: [root, `--user-data-dir=${userDataDir}`, '--no-sandbox', '--disable-gpu'],
  env: { ...process.env, VD_LICENSE_PROVIDER: 'mock' },
});
const page = await app.firstWindow();
await page.setViewportSize({ width: 1280, height: 820 });
await page.waitForLoadState('domcontentloaded');
await page.waitForTimeout(2500);
await page.evaluate(() => localStorage.setItem('vd-hide-welcome-twitch-popup', '1'));
await page.waitForSelector('.sound-card');

await page.click('#toggle-drag-mode');
await page.evaluate(() =>
  window.vdDeckGrid.setLayout({ mode: 'preset', presetId: '3x4' }, { persist: false }),
);
await page.waitForTimeout(400);
await page.click('#toggle-drag-mode');
await page.click('#toggle-drag-mode');

let i = 0;
const shot = async (name) => {
  const p = path.join(outDir, name);
  await page.screenshot({ path: p });
  await page.screenshot({ path: path.join(frameDir, `frame-${String(i++).padStart(2, '0')}.png`) });
};

await shot('deck-electron-3x4-edit-on.png');
await drag(page, 'Button 5', 2);
await shot('deck-electron-after-drag.png');
await page.evaluate(() =>
  window.vdDeckGrid.setLayout({ mode: 'preset', presetId: '4x3' }, { persist: false }),
);
await page.waitForTimeout(300);
await page.click('#toggle-drag-mode');
await page.click('#toggle-drag-mode');
await shot('deck-electron-4x3-grid.png');
await drag(page, 'Button 8', 4);
await shot('deck-electron-4x3-after-drag.png');

await app.close();

const listFile = path.join(frameDir, 'list.txt');
const frames = fs.readdirSync(frameDir).filter((f) => f.endsWith('.png')).sort();
fs.writeFileSync(
  listFile,
  frames.map((f) => `file '${path.join(frameDir, f)}'\nduration 0.6`).join('\n') +
    `\nfile '${path.join(frameDir, frames[frames.length - 1])}'`,
);
const webm = path.join(outDir, 'deck-drag-electron.webm');
const ff = spawnSync(
  'ffmpeg',
  ['-y', '-f', 'concat', '-safe', '0', '-i', listFile, '-vf', 'fps=2', '-pix_fmt', 'yuv420p', webm],
  { encoding: 'utf8' },
);
if (ff.status === 0) console.log('Wrote', webm);
else console.log('ffmpeg unavailable; frames in', frameDir);