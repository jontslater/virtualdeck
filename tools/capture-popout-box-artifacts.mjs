/**
 * Capture unified pop-out box proof screenshots (5 scenarios + preferences).
 * Usage: xvfb-run -a node tools/capture-popout-box-artifacts.mjs
 */
import fs from 'fs';
import crypto from 'crypto';
import path from 'path';
import { fileURLToPath } from 'url';
import { _electron as electron } from 'playwright';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(__dirname, '..');
const outDir = '/opt/cursor/artifacts';
const userData =
  process.env.VD_USER_DATA ||
  path.join(process.env.HOME || '/tmp', '.config', 'virtualdeck');
const defaultProfilePath = path.join(userData, 'profile-default.json');

fs.mkdirSync(outDir, { recursive: true });

function seedProfile() {
  fs.mkdirSync(userData, { recursive: true });
  fs.writeFileSync(
    path.join(userData, 'profiles-meta.json'),
    JSON.stringify(
      {
        activeProfile: 'default',
        profiles: [{ id: 'default', name: 'Default Profile', created: new Date().toISOString() }],
      },
      null,
      2,
    ),
  );
  const samples = [
    { id: 'demo-brb', name: 'BRB', label: 'BRB', type: 'sound', hotkey: 'Ctrl+Shift+1' },
    { id: 'demo-hype', name: 'Hype', label: 'Hype', type: 'sound', hotkey: 'Ctrl+Shift+2' },
    { id: 'demo-clip', name: 'Clip', label: 'Clip', type: 'sound', hotkey: 'Alt+F9' },
    { id: 'demo-long', name: 'Long', label: 'Long', type: 'sound', hotkey: 'Ctrl+Shift+Alt+F12' },
    { id: 'demo-pg', name: 'Scroll', label: 'Scroll', type: 'sound', hotkey: 'Page Down' },
    { id: 'demo-nohk', name: 'Plain', label: 'Plain', type: 'sound' },
  ];
  let profile = { buttons: samples, uiSettings: { masterVolume: 100, theme: 'dark' } };
  if (fs.existsSync(defaultProfilePath)) {
    try {
      profile = { ...JSON.parse(fs.readFileSync(defaultProfilePath, 'utf8')), buttons: samples };
    } catch {
      /* use default */
    }
  }
  fs.writeFileSync(defaultProfilePath, JSON.stringify(profile, null, 2));
  const skinsDir = path.join(userData, 'skins');
  fs.mkdirSync(skinsDir, { recursive: true });
  for (const id of ['minimal-white', 'neon-cyber']) {
    const src = path.join(root, 'skins', `${id}.json`);
    if (fs.existsSync(src)) {
      fs.copyFileSync(src, path.join(skinsDir, `${id}.json`));
    }
  }
}

async function launchApp() {
  return electron.launch({
    args: ['.', '--no-sandbox', `--user-data-dir=${userData}`],
    executablePath: path.join(root, 'node_modules', 'electron', 'dist', 'electron'),
    cwd: root,
    env: {
      ...process.env,
      ELECTRON_DISABLE_GPU: '1',
    },
    timeout: 180000,
  });
}

async function dismissTwitchBanner(page) {
  await page.evaluate(() => {
    try {
      localStorage.setItem('vd_hide_twitch_banner', '1');
    } catch (e) {}
    document.getElementById('vd-twitch-conn-banner')?.remove();
  });
}

function findBoxWindow(app) {
  return app.windows().find((w) => w.url().includes('popouts/docked-shell.html'));
}

async function savePopoutsConfig(page, mode) {
  await page.evaluate(async (m) => {
    const cfg = await window.electronAPI.popoutsGetConfig();
    const order = ['buttons', 'chat', 'stats', 'raven', 'reminders', 'events'];
    cfg.dockCombined = true;
    if (m === 'buttons-only') {
      cfg.entries = cfg.entries.map((e) => ({
        ...e,
        enabled: e.id === 'buttons',
        order: order.indexOf(e.id),
        customization:
          e.id === 'buttons'
            ? {
                ...(e.customization || {}),
                gridCols: 3,
                gridRows: 3,
                showHotkeys: true,
                buttonIds: [],
              }
            : e.customization,
      }));
    } else if (m === 'all') {
      cfg.entries = cfg.entries.map((e) => ({
        ...e,
        enabled: true,
        order: order.indexOf(e.id),
        customization:
          e.id === 'buttons'
            ? {
                ...(e.customization || {}),
                gridCols: 3,
                gridRows: 3,
                showHotkeys: true,
                buttonIds: [],
              }
            : e.customization,
      }));
    } else if (m === 'reorder') {
      const rev = ['events', 'raven', 'reminders', 'stats', 'chat', 'buttons'];
      cfg.entries = cfg.entries.map((e) => ({
        ...e,
        order: rev.indexOf(e.id),
      }));
    }
    await window.electronAPI.popoutsSaveConfig(cfg);
  }, mode);
}

async function openBox(page) {
  await page.evaluate(async () => {
    await window.electronAPI.popoutsOpen('buttons');
  });
  await page.waitForTimeout(2000);
}

async function applySkin(page, app, skinId) {
  await page.waitForFunction(
    () => window.themeManager && typeof window.themeManager.applyThemeImmediate === 'function',
    { timeout: 30000 },
  );
  const box = findBoxWindow(app);
  if (!box) throw new Error('Pop-out box missing for skin apply');
  await page.evaluate(async (id) => {
    await window.themeManager.applyThemeImmediate(id, { force: true });
    if (window.electronAPI?.popoutsSyncTheme) await window.electronAPI.popoutsSyncTheme();
  }, skinId);
  await page.waitForTimeout(400);
  await box.evaluate(async (id) => {
    if (window.vdPopoutTheme?.applyTheme) {
      await window.vdPopoutTheme.applyTheme(id, window.popoutAPI);
    }
  }, skinId);
  await box.waitForTimeout(1200);
  return box.evaluate(() => {
    const r = document.querySelector('.popout-root');
    const cs = r ? getComputedStyle(r) : null;
    return {
      bg: cs ? cs.backgroundColor : '',
      theme: document.documentElement.getAttribute('data-theme'),
      hasSkin: !!document.getElementById('vd-skin-styles'),
    };
  });
}

function fileHash(filePath) {
  const buf = fs.readFileSync(filePath);
  return crypto.createHash('sha256').update(buf).digest('hex');
}

async function screenshotBox(box, filePath) {
  try {
    await box.setViewportSize({ width: 520, height: 640 });
  } catch {
    // window may be smaller than requested
  }
  const clip = await box.evaluate(() => {
    const el = document.querySelector('.popout-root');
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return {
      x: Math.max(0, r.x),
      y: Math.max(0, r.y),
      width: Math.max(1, Math.ceil(r.width)),
      height: Math.max(1, Math.ceil(r.height)),
    };
  });
  try {
    await box.screenshot({
      path: filePath,
      ...(clip ? { clip } : {}),
      timeout: 25000,
      animations: 'disabled',
    });
  } catch (err) {
    const session = await box.context().newCDPSession(box);
    const { data } = await session.send('Page.captureScreenshot', { format: 'png' });
    fs.writeFileSync(filePath, Buffer.from(data, 'base64'));
  }
}

async function assertGridColumns(box, minCols = 2) {
  const cols = await box.evaluate(() => {
    const grid = document.querySelector('.popout-sound-grid--fixed-cols');
    if (!grid) return 0;
    const style = getComputedStyle(grid);
    const m = style.gridTemplateColumns.match(/repeat\((\d+)/);
    if (m) return parseInt(m[1], 10);
    return style.gridTemplateColumns.split(' ').filter((p) => p && p !== 'none').length;
  });
  if (cols < minCols) throw new Error(`Expected >=${minCols} button grid columns, got ${cols}`);
  return cols;
}

async function assertTileCount(box, minTiles) {
  const n = await box.locator('.popout-box-tile').count();
  if (n < minTiles) throw new Error(`Expected >=${minTiles} tiles, got ${n}`);
  return n;
}

async function run() {
  seedProfile();
  const app = await launchApp();
  const page = await app.firstWindow();
  await page.waitForLoadState('load');
  await page.waitForSelector('#preferences-modal', { state: 'attached', timeout: 120000 });
  await page.waitForTimeout(3000);
  await dismissTwitchBanner(page);

  // Preferences heading (modal content only)
  const prefOk = await page.evaluate(() => {
    try {
      if (typeof openPreferencesModal === 'function') {
        openPreferencesModal();
        const m = document.getElementById('preferences-modal');
        return !!(m && !m.classList.contains('hidden'));
      }
      return false;
    } catch (e) {
      return String(e);
    }
  });
  if (prefOk !== true) {
    throw new Error(`openPreferencesModal failed: ${prefOk}`);
  }
  await page.waitForTimeout(400);
  await page.evaluate(() => {
    const modal = document.getElementById('preferences-modal');
    const panel = modal?.querySelector('.preferences-modal-content');
    const body = modal?.querySelector('.preferences-content');
    if (panel) panel.scrollTop = 0;
    if (body) body.scrollTop = 0;
  });
  const headerPath = path.join(outDir, 'electron-preferences-heading.png');
  const headerShot = await page.evaluate(async (outHint) => {
    const panel = document.querySelector('#preferences-modal:not(.hidden) .modal-header');
    if (!panel) return { ok: false, reason: 'no header' };
    const r = panel.getBoundingClientRect();
    return {
      ok: true,
      clip: {
        x: Math.max(0, r.x),
        y: Math.max(0, r.y),
        width: Math.ceil(r.width),
        height: Math.ceil(r.height),
      },
      text: panel.querySelector('h2')?.textContent || '',
    };
  }, headerPath);
  if (!headerShot.ok) throw new Error(`Preferences header missing: ${headerShot.reason}`);
  if (!/^Preferences/i.test(headerShot.text.trim())) {
    throw new Error(`Preferences heading wrong: ${headerShot.text}`);
  }
  await page.screenshot({
    path: headerPath,
    clip: headerShot.clip,
    animations: 'disabled',
    timeout: 60000,
  });

  await savePopoutsConfig(page, 'buttons-only');
  await openBox(page);
  let box = findBoxWindow(app);
  if (!box) throw new Error('Pop-out box window missing');
  await box.waitForSelector('.popout-sound-grid--fixed-cols', { state: 'attached', timeout: 30000 });
  await assertGridColumns(box, 2);
  await page.evaluate(() => document.getElementById('preferences-modal')?.classList.add('hidden'));
  await screenshotBox(box, path.join(outDir, 'electron-popout-box-buttons-grid.png'));

  await savePopoutsConfig(page, 'all');
  await page.waitForTimeout(1500);
  box = findBoxWindow(app);
  if (!box) {
    await openBox(page);
    box = findBoxWindow(app);
  }
  await assertTileCount(box, 5);
  await screenshotBox(box, path.join(outDir, 'electron-popout-box-all-sections.png'));

  await savePopoutsConfig(page, 'reorder');
  await page.waitForTimeout(1200);
  const orderText = await box.evaluate(() =>
    [...document.querySelectorAll('.popout-box-tile')].map((t) => t.getAttribute('data-section-id')),
  );
  if (orderText[0] !== 'events' || orderText[orderText.length - 1] !== 'buttons') {
    throw new Error(`Reorder failed: ${orderText.join(',')}`);
  }
  await screenshotBox(box, path.join(outDir, 'electron-popout-box-reordered.png'));

  const whitePath = path.join(outDir, 'electron-popout-box-skin-minimal-white.png');
  const neonPath = path.join(outDir, 'electron-popout-box-skin-neon-cyber.png');
  const whiteMetrics = await applySkin(page, app, 'minimal-white');
  box = findBoxWindow(app);
  await screenshotBox(box, whitePath);
  const neonMetrics = await applySkin(page, app, 'neon-cyber');
  box = findBoxWindow(app);
  await screenshotBox(box, neonPath);

  if (whiteMetrics.bg === neonMetrics.bg && whiteMetrics.theme === neonMetrics.theme) {
    throw new Error(
      `Skin metrics unchanged: ${JSON.stringify({ whiteMetrics, neonMetrics })}`,
    );
  }
  if (fileHash(whitePath) === fileHash(neonPath)) {
    throw new Error('Skin screenshots are byte-identical');
  }

  await app.close();
  const paths = [
    'electron-preferences-heading.png',
    'electron-popout-box-buttons-grid.png',
    'electron-popout-box-all-sections.png',
    'electron-popout-box-reordered.png',
    'electron-popout-box-skin-minimal-white.png',
    'electron-popout-box-skin-neon-cyber.png',
  ].map((f) => path.join(outDir, f));
  console.log('Artifacts:\n' + paths.join('\n'));
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});