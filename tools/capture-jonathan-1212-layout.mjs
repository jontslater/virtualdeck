/**
 * 1.2.12 deck/chat layout regression screenshots.
 * Run: xvfb-run -a node tools/capture-jonathan-1212-layout.mjs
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
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vd-1212-cap-'));
  seedDragTestUserData(userDataDir, { buttonCount: 14 });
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
  await page.waitForTimeout(2500);
  await page.evaluate(() => {
    localStorage.setItem('vd-hide-welcome-twitch-popup', '1');
    document.getElementById('vd-twitch-conn-banner')?.remove();
    const chat = document.getElementById('twitch-chat-container');
    if (chat) {
      chat.classList.remove('hidden', 'collapsed');
      document.getElementById('toggle-chat').textContent = '−';
    }
  });
  await page.waitForFunction(() => window.__vdProfileDeckGridLoaded === true, { timeout: 60000 });
  await page.waitForTimeout(600);
  return { app, page };
}

async function shot(page, name) {
  const outPath = path.join(outDir, name);
  await page.screenshot({ path: outPath, animations: 'disabled', timeout: 30000 });
  console.log('Wrote', outPath);
  return outPath;
}

async function prepare(page, presetId) {
  await page.evaluate((pid) => {
    window.scrollTo(0, 0);
    if (pid === 'auto') {
      window.vdDeckGrid.setLayout({ mode: 'auto', presetId: 'auto' }, { persist: false });
    } else {
      window.vdDeckGrid.setLayout({ mode: 'preset', presetId: pid }, { persist: false });
    }
    window.vdTalkReminders?.setEnabled(true);
    window.vdSyncDeckChatLayout?.();
  }, presetId);
  await page.waitForTimeout(700);
}

async function assertLayout(page, label, expectCols) {
  const m = await page.evaluate(() => {
    const grid = document.getElementById('sound-grid');
    const chat = document.getElementById('twitch-chat-container');
    const preset = document.getElementById('deck-grid-preset')?.value;
    const msgs = document.getElementById('twitch-chat-messages');
    const gridRect = grid?.getBoundingClientRect();
    const chatRect = chat?.getBoundingClientRect();
    const msgRect = msgs?.getBoundingClientRect();
    const visible = grid?.querySelectorAll('.sound-card:not(.page-hidden)').length;
    return {
      preset,
      paginationCols: window.paginationCols,
      gridCols: grid?.dataset.gridCols,
      gridW: gridRect?.width,
      chatH: chatRect?.height,
      msgH: msgRect?.height,
      chatCollapsed: chat?.classList.contains('collapsed'),
      visibleCards: visible,
    };
  });
  if (m.chatCollapsed || (m.msgH || 0) < 80) {
    throw new Error(`${label}: chat body too small ${JSON.stringify(m)}`);
  }
  if ((m.chatH || 0) < 180) {
    throw new Error(`${label}: chat height not matched to grid ${JSON.stringify(m)}`);
  }
  if (expectCols != null && m.paginationCols !== expectCols && m.gridCols !== String(expectCols)) {
    throw new Error(`${label}: expected ${expectCols} cols, got ${JSON.stringify(m)}`);
  }
  console.log(label, m);
  return m;
}

const { app, page } = await launchApp();
await page.setViewportSize({ width: 1920, height: 1080 });

await prepare(page, '4x3');
await assertLayout(page, '4x3', 4);
await shot(page, 'jonathan-1212-deck-4x3-chat-toggle-on-1920.png');

await prepare(page, 'auto');
const autoM = await assertLayout(page, 'auto', null);
if ((autoM.paginationCols || 0) < 4) {
  throw new Error(`auto mode too few columns: ${JSON.stringify(autoM)}`);
}
await shot(page, 'jonathan-1212-deck-auto-chat-toggle-on-1920.png');

await app.close();
console.log('1.2.12 layout screenshots OK.');