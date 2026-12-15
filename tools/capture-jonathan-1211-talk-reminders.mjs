/**
 * 1.2.11 talk reminders UX screenshots.
 * Run: xvfb-run -a node tools/capture-jonathan-1211-talk-reminders.mjs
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

async function launchApp() {
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vd-1211-cap-'));
  seedDragTestUserData(userDataDir, { buttonCount: 8 });
  const app = await electron.launch({
    executablePath: require('electron'),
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
  await page.waitForSelector('#talk-reminders-toolbar-toggle', { timeout: 60000 });
  return { app, page };
}

async function shot(page, name) {
  const outPath = path.join(outDir, name);
  await page.screenshot({ path: outPath, animations: 'disabled', timeout: 30000 });
  console.log('Wrote', outPath);
  return outPath;
}

const { app, page } = await launchApp();
await page.setViewportSize({ width: 1920, height: 1080 });
await page.waitForTimeout(500);

await page.evaluate(() => window.closeAllAppMenus?.());
await page.locator('#menu-tools-btn').click();
await page.waitForSelector('#menu-tools-dropdown:not(.hidden)', { state: 'visible' });
const toolsShot = await shot(page, 'jonathan-1211-tools-menu-1920.png');

const topItem = await page.evaluate(() => {
  const first = document.querySelector('#menu-tools-dropdown .menu-dropdown-content > .menu-dropdown-item');
  return {
    id: first?.id,
    text: first?.textContent?.trim(),
    visible: first && first.getBoundingClientRect().height > 0,
  };
});
if (topItem.id !== 'menu-tools-talk-reminders' || !topItem.visible) {
  throw new Error(`Tools menu top item wrong: ${JSON.stringify(topItem)}`);
}

await page.evaluate(() => window.closeAllAppMenus?.());
await page.waitForTimeout(200);

await page.evaluate(() => window.vdTalkReminders.setEnabled(false));
await page.waitForTimeout(300);
const offPressed = await page.evaluate(() =>
  document.getElementById('talk-reminders-toolbar-toggle')?.getAttribute('aria-pressed'),
);
if (offPressed !== 'false') throw new Error(`Expected toggle off, got aria-pressed=${offPressed}`);
await shot(page, 'jonathan-1211-talk-reminders-toggle-off-1920.png');

await page.evaluate(() => window.vdTalkReminders.setEnabled(true));
await page.waitForTimeout(300);
const onPressed = await page.evaluate(() =>
  document.getElementById('talk-reminders-toolbar-toggle')?.getAttribute('aria-pressed'),
);
if (onPressed !== 'true') throw new Error(`Expected toggle on, got aria-pressed=${onPressed}`);
await shot(page, 'jonathan-1211-talk-reminders-toggle-on-1920.png');

const persisted = await page.evaluate(async () => {
  const cfg = await window.electronAPI.popoutsGetConfig();
  const entry = cfg?.entries?.find((e) => e.id === 'reminders');
  return !!entry?.enabled;
});
if (!persisted) throw new Error('Reminders enabled state not persisted');

console.log('Tools menu:', toolsShot);
await app.close();
console.log('All 1.2.11 talk-reminder screenshots OK.');