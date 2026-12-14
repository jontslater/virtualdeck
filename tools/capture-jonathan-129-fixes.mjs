/**
 * Screenshots for Jonathan 1.2.9 integration fixes (grid toolbar + chat dock, Tools menu).
 * Run: xvfb-run -a node tools/capture-jonathan-129-fixes.mjs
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

async function launchApp(size) {
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vd-129-cap-'));
  seedDragTestUserData(userDataDir, { buttonCount: 12 });
  const electronPath = require('electron');
  const app = await electron.launch({
    executablePath: electronPath,
    args: [root, `--user-data-dir=${userDataDir}`, '--no-sandbox'],
    env: { ...process.env, ELECTRON_DISABLE_SECURITY_WARNINGS: '1' },
  });
  const page = await app.firstWindow();
  await page.setViewportSize(size);
  await page.waitForLoadState('domcontentloaded');
  await page.waitForTimeout(2500);
  return { app, page };
}

async function shot(page, name) {
  const outPath = path.join(outDir, name);
  await page.screenshot({ path: outPath, animations: 'disabled' });
  console.log('Wrote', outPath);
  return outPath;
}

const size = { width: 1366, height: 768 };
const { app, page } = await launchApp(size);

await page.evaluate(() => {
  const chat = document.getElementById('twitch-chat-container');
  if (chat) chat.classList.remove('collapsed');
  window.vdDeckGrid.setLayout({ mode: 'preset', presetId: '4x3' }, { persist: false });
  if (typeof window.computePagination === 'function') window.computePagination();
  if (typeof window.renderCurrentPage === 'function') window.renderCurrentPage();
  if (typeof window.vdSyncDeckChatLayout === 'function') window.vdSyncDeckChatLayout();
});
await page.waitForTimeout(800);
await shot(page, 'jonathan-129-deck-grid-chat-1366.png');

await page.setViewportSize({ width: 1920, height: 1080 });
await page.waitForTimeout(400);
await page.evaluate(() => {
  if (typeof window.vdSyncDeckChatLayout === 'function') window.vdSyncDeckChatLayout();
});
await shot(page, 'jonathan-129-deck-grid-chat-1920.png');

await page.locator('#menu-tools-btn').click();
await page.waitForTimeout(400);
await shot(page, 'jonathan-129-tools-menu-1920.png');

await page.evaluate(() => {
  if (window.closeAllAppMenus) window.closeAllAppMenus();
  if (window.VDSetupGuidesViewer) window.VDSetupGuidesViewer.openSetupGuide('custom-goal-widget');
});
await page.waitForTimeout(500);
await shot(page, 'jonathan-129-in-app-help-guide.png');

await page.evaluate(() => {
  if (window.closeSetupGuidesModal) window.closeSetupGuidesModal();
  if (window.openWhatsNewModal) window.openWhatsNewModal('menu', null);
});
await page.waitForTimeout(500);
await shot(page, 'jonathan-129-whats-new.png');

await app.close();