/**
 * Real Electron (xvfb) verification for pop-out manager + buttons hotkey badges.
 * Usage: xvfb-run -a node tools/verify-popouts-electron.mjs
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { _electron as electron } from 'playwright';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(__dirname, '..');
const outDir = '/opt/cursor/artifacts';
const userData =
  process.env.VD_USER_DATA ||
  path.join(process.env.HOME || '/tmp', '.config', 'virtualdeck');
const prefsPath = path.join(userData, 'preferences.json');
const defaultProfilePath = path.join(userData, 'profile-default.json');

fs.mkdirSync(outDir, { recursive: true });

function readPopoutOrder() {
  if (!fs.existsSync(prefsPath)) return null;
  const prefs = JSON.parse(fs.readFileSync(prefsPath, 'utf8'));
  const entries = prefs.popouts && prefs.popouts.entries;
  if (!Array.isArray(entries)) return null;
  return [...entries].sort((a, b) => a.order - b.order).map((e) => e.id);
}

function seedDeckHotkeys() {
  fs.mkdirSync(userData, { recursive: true });
  let profile = { buttons: [], uiSettings: { masterVolume: 100 } };
  if (fs.existsSync(defaultProfilePath)) {
    try {
      profile = JSON.parse(fs.readFileSync(defaultProfilePath, 'utf8'));
    } catch {
      // use default
    }
  }
  const samples = [
    { id: 'demo-brb', name: 'BRB', label: 'BRB', type: 'sound', hotkey: 'Ctrl+Shift+1' },
    { id: 'demo-hype', name: 'Hype', label: 'Hype', type: 'sound', hotkey: 'Ctrl+Shift+2' },
    { id: 'demo-clip', name: 'Clip', label: 'Clip', type: 'sound', hotkey: 'Alt+F9' },
    { id: 'demo-nohk', name: 'Plain', label: 'Plain', type: 'sound' },
  ];
  const byId = new Map((profile.buttons || []).map((b) => [b.id, b]));
  for (const s of samples) {
    byId.set(s.id, { ...byId.get(s.id), ...s });
  }
  profile.buttons = samples.map((s) => byId.get(s.id));
  fs.writeFileSync(defaultProfilePath, JSON.stringify(profile, null, 2));
}

async function launchApp() {
  return electron.launch({
    args: ['.', '--no-sandbox'],
    executablePath: path.join(root, 'node_modules', 'electron', 'dist', 'electron'),
    cwd: root,
    env: {
      ...process.env,
      ELECTRON_DISABLE_GPU: '1',
    },
    timeout: 120000,
  });
}

async function openPreferencesPopouts(page) {
  await page.evaluate(() => {
    if (typeof openPreferencesModal === 'function') openPreferencesModal();
  });
  await page.waitForSelector('#preferences-modal:not(.hidden)', { timeout: 15000 });
  await page.locator('#popouts-manager-section').scrollIntoViewIfNeeded();
  await page.waitForSelector('#popouts-manager-list .popouts-manager-row', { timeout: 15000 });
}

async function dragRowOnto(page, fromId, toId) {
  const from = page.locator(`.popouts-manager-row[data-id="${fromId}"]`);
  const to = page.locator(`.popouts-manager-row[data-id="${toId}"]`);
  await from.dragTo(to);
  await page.waitForTimeout(300);
}

async function run() {
  seedDeckHotkeys();
  const orderBefore = readPopoutOrder();

  const app = await launchApp();
  const page = await app.firstWindow();
  await page.waitForLoadState('load');
  await page.waitForTimeout(2500);

  await openPreferencesPopouts(page);
  await page.screenshot({
    path: path.join(outDir, 'electron-popout-manager.png'),
    fullPage: false,
  });

  const ids = await page.$$eval('.popouts-manager-row', (rows) =>
    rows.map((r) => r.dataset.id),
  );
  console.log('Manager row ids:', ids.join(', '));

  const dragPlan = [
    ['events', 'chat'],
    ['reminders', 'stats'],
    ['raven', 'buttons'],
    ['chat', 'events'],
    ['stats', 'reminders'],
  ];
  for (const [from, to] of dragPlan) {
    if (ids.includes(from) && ids.includes(to)) {
      await dragRowOnto(page, from, to);
    }
  }
  await page.waitForTimeout(800);
  const idsAfterDrag = await page.$$eval('.popouts-manager-row', (rows) =>
    rows.map((r) => r.dataset.id),
  );
  console.log('Order after drags:', idsAfterDrag.join(', '));

  await page.screenshot({
    path: path.join(outDir, 'electron-popout-manager-reordered.png'),
    fullPage: false,
  });

  const orderAfterDrag = readPopoutOrder();
  console.log('Persisted order:', orderAfterDrag && orderAfterDrag.join(', '));

  await page.evaluate(async () => {
    if (window.electronAPI && window.electronAPI.popoutsOpen) {
      await window.electronAPI.popoutsOpen('buttons');
    }
  });
  await page.waitForTimeout(2000);

  const pages = app.windows();
  const popout = pages.find((w) => w.url().includes('popouts/shell.html'));
  if (popout) {
    await popout.waitForSelector('.popout-btn', { timeout: 10000 });
    await popout.waitForTimeout(500);
    await popout.screenshot({
      path: path.join(outDir, 'electron-popout-buttons-hotkeys.png'),
    });
    const badges = await popout.$$eval('.popout-btn-hotkey', (els) =>
      els.map((e) => e.textContent),
    );
    console.log('Hotkey badges:', badges.length ? badges.join(' | ') : '(none)');
    if (badges.length < 2) {
      throw new Error('Expected at least 2 hotkey badges on buttons pop-out');
    }
  } else {
    console.warn('Buttons pop-out window not found; windows:', pages.map((w) => w.url()));
  }

  await app.close();
  await page.waitForTimeout(500).catch(() => {});

  const app2 = await launchApp();
  const page2 = await app2.firstWindow();
  await page2.waitForLoadState('load');
  await page2.waitForTimeout(2000);
  const orderAfterRestart = readPopoutOrder();
  console.log('Order after restart:', orderAfterRestart && orderAfterRestart.join(', '));

  await openPreferencesPopouts(page2);
  const idsRestart = await page2.$$eval('.popouts-manager-row', (rows) =>
    rows.map((r) => r.dataset.id),
  );
  console.log('UI order after restart:', idsRestart.join(', '));

  const persistedOk =
    orderAfterRestart &&
    orderAfterDrag &&
    orderAfterRestart.length === orderAfterDrag.length &&
    orderAfterRestart.every((id, i) => id === orderAfterDrag[i]);

  await app2.close();

  if (!persistedOk) {
    console.error('FAIL: drag order did not persist across restart');
    console.error('after drag file:', orderAfterDrag);
    console.error('after restart file:', orderAfterRestart);
    process.exit(1);
  }
  console.log('OK: reorder persisted after restart');
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});