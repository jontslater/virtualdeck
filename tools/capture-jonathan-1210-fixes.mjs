/**
 * Jonathan 1.2.10 integration evidence screenshots.
 * Run: xvfb-run -a node tools/capture-jonathan-1210-fixes.mjs
 */
import fs from 'fs';
import os from 'os';
import path from 'path';
import { fileURLToPath } from 'url';
import { createRequire } from 'module';
import { _electron as electron } from 'playwright';

const require = createRequire(import.meta.url);
const crypto = require('crypto');
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(__dirname, '..');
const outDir = '/opt/cursor/artifacts';
const { seedDragTestUserData } = require('../lib/deck-e2e-seed.js');

fs.mkdirSync(outDir, { recursive: true });

function hashFile(p) {
  return crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
}

async function launchApp() {
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vd-1210-cap-'));
  seedDragTestUserData(userDataDir, { buttonCount: 14 });
  const electronPath = require('electron');
  const app = await electron.launch({
    executablePath: electronPath,
    args: [root, `--user-data-dir=${userDataDir}`, '--no-sandbox', '--disable-gpu'],
    env: {
      ...process.env,
      VD_LICENSE_PROVIDER: 'mock',
      ELECTRON_DISABLE_SECURITY_WARNINGS: '1',
    },
  });
  const page = await app.firstWindow();
  await page.waitForLoadState('domcontentloaded');
  await page.waitForTimeout(2000);
  await page.evaluate(() => {
    localStorage.setItem('vd-hide-welcome-twitch-popup', '1');
    document.getElementById('vd-twitch-conn-banner')?.remove();
  });
  await page.waitForSelector('.sound-card', { timeout: 60000 });
  return { app, page };
}

async function prepareDeck(page) {
  await page.evaluate(() => {
    window.scrollTo(0, 0);
    const chat = document.getElementById('twitch-chat-container');
    if (chat) chat.classList.remove('collapsed', 'hidden');
    if (window.vdDeckGrid) {
      window.vdDeckGrid.setLayout({ mode: 'preset', presetId: '4x3' }, { persist: false });
    }
    if (typeof window.vdSyncDeckChatLayout === 'function') window.vdSyncDeckChatLayout();
    else {
      if (typeof window.computePagination === 'function') window.computePagination();
      if (typeof window.renderCurrentPage === 'function') window.renderCurrentPage();
    }
  });
  await page.waitForTimeout(600);
}

async function assertModalOpen(page, selector, label) {
  const open = await page.evaluate((sel) => {
    const el = document.querySelector(sel);
    if (!el) return { ok: false, reason: 'missing element' };
    if (el.classList.contains('hidden')) return { ok: false, reason: 'has hidden class' };
    const cs = getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden') {
      return { ok: false, reason: `display=${cs.display}` };
    }
  const rect = el.getBoundingClientRect();
    if (rect.width < 80 || rect.height < 80) {
      return { ok: false, reason: `size ${rect.width}x${rect.height}` };
    }
    return { ok: true };
  }, selector);
  if (!open.ok) {
    throw new Error(`${label} modal not visible: ${open.reason}`);
  }
}

async function shot(page, name) {
  const outPath = path.join(outDir, name);
  await page.screenshot({ path: outPath, animations: 'disabled', timeout: 30000 });
  console.log('Wrote', outPath);
  return outPath;
}

const { app, page } = await launchApp();

await page.setViewportSize({ width: 1366, height: 768 });
await prepareDeck(page);
await page.evaluate(() => {
  if (typeof window.vdSyncDeckChatLayout === 'function') window.vdSyncDeckChatLayout();
});
await page.waitForTimeout(400);
const deck1366 = await shot(page, 'jonathan-1210-deck-grid-chat-1366.png');

const overflow1366 = await page.evaluate(() => {
  const grid = document.getElementById('sound-grid');
  const cards = Array.from(grid?.querySelectorAll('.sound-card:not(.page-hidden)') || []);
  const ceiling = [
    document.getElementById('profile-panel'),
    document.getElementById('pagination-controls'),
  ]
    .filter(Boolean)
    .map((el) => el.getBoundingClientRect().top)
    .reduce((m, t) => Math.min(m, t), window.innerHeight);
  const bad = cards.filter((c) => c.getBoundingClientRect().bottom > ceiling - 4);
  return {
    ceiling,
    bad: bad.length,
    cardSize: getComputedStyle(document.documentElement).getPropertyValue('--card-size'),
    viewportRows: window.__vdViewportMaxRows,
    overlapPx: typeof window.vdGridBottomOverlapPx === 'function' ? window.vdGridBottomOverlapPx() : null,
  };
});
if (overflow1366.bad > 0) {
  throw new Error(`1366 layout: ${overflow1366.bad} cards overlap bottom chrome (ceiling=${overflow1366.ceiling})`);
}
console.log('1366 fit OK', overflow1366);

await page.setViewportSize({ width: 1920, height: 1080 });
await page.waitForTimeout(400);
await prepareDeck(page);
await shot(page, 'jonathan-1210-deck-grid-chat-1920.png');

const center1920 = await page.evaluate(() => {
  const container = document.querySelector('.container');
  const grid = document.getElementById('sound-grid');
  const chat = document.getElementById('twitch-chat-container');
  if (!container || !grid || !chat) return null;
  const c = container.getBoundingClientRect();
  const left = Math.min(grid.getBoundingClientRect().left, chat.getBoundingClientRect().left);
  const right = Math.max(grid.getBoundingClientRect().right, chat.getBoundingClientRect().right);
  const blockCenter = (left + right) / 2;
  const containerCenter = (c.left + c.right) / 2;
  return { delta: Math.abs(blockCenter - containerCenter), leftGap: left - c.left, rightGap: c.right - right };
});
if (center1920 && center1920.delta > 80) {
  throw new Error(`1920 deck block not centered: delta=${center1920.delta}px`);
}
console.log('1920 center OK', center1920);

await page.locator('#menu-tools-btn').click();
await page.waitForTimeout(350);
await shot(page, 'jonathan-1210-tools-menu-1920.png');
await page.evaluate(() => {
  if (window.closeAllAppMenus) window.closeAllAppMenus();
});

await page.evaluate(async () => {
  if (window.closeSetupGuidesModal) window.closeSetupGuidesModal();
  if (window.closeWhatsNewModal) window.closeWhatsNewModal();
  if (window.closePreferencesModal) window.closePreferencesModal();
});
await page.waitForTimeout(200);

await page.evaluate(async () => {
  await window.VDSetupGuidesViewer.openSetupGuide('custom-goal-widget');
});
await page.waitForTimeout(400);
await assertModalOpen(page, '#setup-guides-modal', 'Setup guide');
const guideShot = await shot(page, 'jonathan-1210-in-app-help-guide.png');

await page.evaluate(() => window.closeSetupGuidesModal());
await page.waitForTimeout(250);

const releasePayload = await page.evaluate(async () => {
  if (window.electronAPI?.whatsNewGetRelease) {
    return window.electronAPI.whatsNewGetRelease();
  }
  return null;
});
await page.evaluate((data) => {
  const rel =
    (data && data.release) ||
    (window.openWhatsNewModal &&
      { version: '1.2.10', intro: 'Test build', features: [{ title: 'Test', body: 'Visible modal' }] });
  window.openWhatsNewModal('menu', rel);
}, releasePayload);
await page.waitForTimeout(400);
await assertModalOpen(page, '#whats-new-modal', "What's new");
const whatsNewShot = await shot(page, 'jonathan-1210-whats-new.png');

const h1 = hashFile(guideShot);
const h2 = hashFile(whatsNewShot);
if (h1 === h2) {
  throw new Error('Guide and Whats New screenshots are identical');
}

await page.evaluate(() => {
  if (window.closeWhatsNewModal) window.closeWhatsNewModal();
  if (window.closeAllAppMenus) window.closeAllAppMenus();
});
await page.waitForTimeout(200);

await page.locator('#menu-file-btn').click();
await page.waitForSelector('#menu-file-dropdown:not(.hidden)', { state: 'visible' });
await shot(page, 'jonathan-1210-file-menu-open.png');
await page.keyboard.press('Escape');
await page.waitForSelector('#menu-file-dropdown.hidden', { state: 'hidden' });
await shot(page, 'jonathan-1210-file-menu-closed.png');

await page.evaluate(() => window.closeAllAppMenus?.());
await page.locator('#menu-tools-btn').click();
await page.waitForSelector('#menu-tools-dropdown:not(.hidden)', { state: 'visible', timeout: 10000 });
await page.evaluate(() => {
  const btn = document.getElementById('menu-tools-talk-prompts');
  const section = btn?.closest('details');
  if (section) section.open = true;
  btn?.click();
});
await page.waitForTimeout(500);
await page.waitForSelector('#preferences-modal:not(.hidden)', { state: 'visible', timeout: 10000 });
await page.waitForSelector('#popouts-customize-panel:not(.hidden)', { state: 'visible', timeout: 10000 });
await page.waitForTimeout(400);
await shot(page, 'jonathan-1210-talk-prompts-preferences.png');

await app.close();
console.log('All screenshots captured and verified.');