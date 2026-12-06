/**
 * Landscape pop-out box proof screenshots.
 * Usage: VD_USER_DATA=/tmp/vd-popout-capture xvfb-run -a node tools/capture-popout-box-artifacts.mjs
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { execFileSync } from 'child_process';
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
  fs.writeFileSync(
    defaultProfilePath,
    JSON.stringify({ buttons: samples, uiSettings: { masterVolume: 100, theme: 'dark' } }, null, 2),
  );
  const skinsDir = path.join(userData, 'skins');
  fs.mkdirSync(skinsDir, { recursive: true });
  for (const id of ['christmas', 'neon-cyber', 'minimal-white']) {
    const src = path.join(root, 'skins', `${id}.json`);
    if (fs.existsSync(src)) fs.copyFileSync(src, path.join(skinsDir, `${id}.json`));
  }
}

async function launchApp() {
  return electron.launch({
    args: ['.', '--no-sandbox', `--user-data-dir=${userData}`],
    executablePath: path.join(root, 'node_modules', 'electron/dist/electron'),
    cwd: root,
    env: { ...process.env, ELECTRON_DISABLE_GPU: '1' },
    timeout: 180000,
  });
}

function findBox(app) {
  return app.windows().find((w) => w.url().includes('popouts/docked-shell.html'));
}

async function savePopoutsAllEnabled(page) {
  await page.evaluate(async () => {
    const order = ['buttons', 'chat', 'stats', 'raven', 'reminders', 'events'];
    const cfg = await window.electronAPI.popoutsGetConfig();
    cfg.dockCombined = true;
    cfg.dockBounds = { x: 80, y: 80, width: 780, height: 400 };
    cfg.entries = cfg.entries.map((e) => ({
      ...e,
      enabled: true,
      order: order.indexOf(e.id),
      customization:
        e.id === 'buttons'
          ? { ...(e.customization || {}), showHotkeys: true, buttonIds: [], cardSize: 88 }
          : e.customization,
    }));
    await window.electronAPI.popoutsSaveConfig(cfg);
  });
}

async function openBox(page) {
  await page.evaluate(() => window.electronAPI.popoutsOpen('buttons'));
  await page.waitForTimeout(2500);
}

async function screenshotBox(box, filePath) {
  try {
    await box.setViewportSize({ width: 780, height: 400 });
  } catch {
    /* ignore */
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
    await box.screenshot({ path: filePath, ...(clip ? { clip } : {}), timeout: 25000, animations: 'disabled' });
  } catch {
    const session = await box.context().newCDPSession(box);
    const { data } = await session.send('Page.captureScreenshot', { format: 'png' });
    fs.writeFileSync(filePath, Buffer.from(data, 'base64'));
  }
}

async function applySkin(page, app, skinId) {
  await page.waitForFunction(
    () => window.themeManager && typeof window.themeManager.applyThemeImmediate === 'function',
    { timeout: 30000 },
  );
  await page.evaluate(async (id) => {
    await window.themeManager.applyThemeImmediate(id, { force: true });
    if (window.electronAPI?.popoutsSyncTheme) await window.electronAPI.popoutsSyncTheme();
  }, skinId);
  const box = findBox(app);
  if (!box) throw new Error('Pop-out missing during skin apply');
  const isBuiltin = skinId === 'dark' || skinId === 'light';
  await box.waitForFunction(
    ({ id, builtin }) => {
      const theme = document.documentElement.getAttribute('data-theme');
      if (theme !== id) return false;
      if (!builtin) {
        const root = document.querySelector('.popout-root');
        if (!document.getElementById('vd-skin-styles')) return false;
        if (root) {
          const border = getComputedStyle(root).borderColor;
          if (!/0,\s*255,\s*255/i.test(border)) return false;
        }
      }
      return true;
    },
    { id: skinId, builtin: isBuiltin },
    { timeout: 20000 },
  );
  const meta = await box.evaluate(() => {
    const root = document.querySelector('.popout-root');
    return {
      theme: document.documentElement.getAttribute('data-theme'),
      hasSkinTag: !!document.getElementById('vd-skin-styles'),
      accent: getComputedStyle(document.documentElement).getPropertyValue('--accent-primary').trim(),
      rootBorder: root ? getComputedStyle(root).borderColor : '',
      rootBg: root ? getComputedStyle(root).backgroundColor : '',
    };
  });
  await box.waitForTimeout(200);
  return meta;
}

async function injectDemo(box) {
  await box.evaluate(() => {
    if (window.vdPopoutBox?.injectDemoFeed) window.vdPopoutBox.injectDemoFeed();
  });
  await box.waitForTimeout(300);
}

async function readFonts(page, box) {
  const dashboard = await page.evaluate(() => {
    const card = document.querySelector('#sound-grid .sound-card .sound-name');
    const body = getComputedStyle(document.body);
    const name = card ? getComputedStyle(card) : null;
    return {
      bodyFamily: body.fontFamily,
      bodySize: body.fontSize,
      bodyWeight: body.fontWeight,
      cardNameFamily: name ? name.fontFamily : null,
      cardNameSize: name ? name.fontSize : null,
      cardNameWeight: name ? name.fontWeight : null,
    };
  });
  const pop = await box.evaluate(() => {
    const card = document.querySelector('.popout-box-buttons-row .sound-name');
    const body = getComputedStyle(document.body);
    const name = card ? getComputedStyle(card) : null;
    return {
      bodyFamily: body.fontFamily,
      cardNameFamily: name ? name.fontFamily : null,
      cardNameSize: name ? name.fontSize : null,
    };
  });
  return { dashboard, popout: pop };
}

async function run() {
  seedProfile();
  const app = await launchApp();
  const page = await app.firstWindow();
  await page.waitForSelector('#sound-grid', { state: 'attached', timeout: 120000 });
  await page.waitForTimeout(5000);
  await page.evaluate(() => {
    try {
      localStorage.setItem('vd_hide_twitch_banner', '1');
    } catch (e) {}
    document.getElementById('vd-twitch-conn-banner')?.remove();
  });

  await savePopoutsAllEnabled(page);
  await openBox(page);
  let box = findBox(app);
  if (!box) throw new Error('Pop-out window missing');

  await injectDemo(box);
  await screenshotBox(box, path.join(outDir, 'electron-popout-landscape-default.png'));

  const pinOnPath = path.join(outDir, 'electron-popout-pin-on.png');
  await box.evaluate(async () => {
    if (window.popoutAPI?.setDockPinned) await window.popoutAPI.setDockPinned(true);
  });
  await box.waitForTimeout(400);
  const pinOnState = await box.evaluate(() => ({
    pressed: document.getElementById('btn-pin')?.getAttribute('aria-pressed'),
  }));
  if (pinOnState.pressed !== 'true') throw new Error('Pin on state wrong');
  await screenshotBox(box, pinOnPath);

  await box.evaluate(async () => {
    if (window.popoutAPI?.setDockPinned) await window.popoutAPI.setDockPinned(false);
  });
  await box.waitForTimeout(400);
  const pinOffState = await box.evaluate(() => ({
    pressed: document.getElementById('btn-pin')?.getAttribute('aria-pressed'),
    off: document.getElementById('btn-pin')?.classList.contains('popout-pin-btn--off'),
  }));
  if (pinOffState.pressed !== 'false' || !pinOffState.off) throw new Error('Pin off state wrong');
  await screenshotBox(box, path.join(outDir, 'electron-popout-pin-off.png'));
  await box.evaluate(async () => {
    if (window.popoutAPI?.setDockPinned) await window.popoutAPI.setDockPinned(true);
  });

  await applySkin(page, app, 'dark');
  box = findBox(app);
  await injectDemo(box);
  const darkPath = path.join(outDir, 'electron-popout-landscape-dark.png');
  await screenshotBox(box, darkPath);

  const neonMeta = await applySkin(page, app, 'neon-cyber');
  box = findBox(app);
  if (!neonMeta.hasSkinTag) {
    throw new Error(`neon-cyber not applied: ${JSON.stringify(neonMeta)}`);
  }
  await injectDemo(box);
  const neonPath = path.join(outDir, 'electron-popout-landscape-neon-cyber.png');
  await screenshotBox(box, neonPath);

  const neonBorder = await box.evaluate(() => {
    const root = document.querySelector('.popout-root');
    return root ? getComputedStyle(root).borderColor : '';
  });
  const accentLooksNeon =
    /00ffff|0,\s*255,\s*255/i.test(neonMeta.accent || '') ||
    /00ffff|0,\s*255,\s*255/i.test(neonBorder || '');
  if (!accentLooksNeon) {
    throw new Error(`neon skin not visible: accent=${neonMeta.accent} border=${neonBorder}`);
  }

  const fonts = await readFonts(page, box);
  fs.writeFileSync(path.join(outDir, 'electron-popout-font-metrics.json'), JSON.stringify(fonts, null, 2));

  const dashCardPath = path.join(outDir, 'electron-font-dashboard-card.png');
  const popCardPath = path.join(outDir, 'electron-font-popout-card.png');
  async function shotSelector(target, selector, filePath) {
    const clip = await target.evaluate((sel) => {
      const el = document.querySelector(sel);
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return {
        x: Math.max(0, r.x),
        y: Math.max(0, r.y),
        width: Math.ceil(r.width),
        height: Math.ceil(r.height),
      };
    }, selector);
    if (!clip) throw new Error(`Missing ${selector}`);
    await target.screenshot({ path: filePath, clip, timeout: 20000, animations: 'disabled' });
  }
  try {
    await shotSelector(page, '#sound-grid .sound-card:not(.add-card)', dashCardPath);
  } catch (err) {
    console.warn('Dashboard card screenshot skipped:', err.message);
  }
  try {
    await shotSelector(box, '.popout-box-buttons-row .sound-card', popCardPath);
  } catch (err) {
    console.warn('Pop-out card screenshot skipped:', err.message);
  }

  const montagePath = path.join(outDir, 'electron-font-dashboard-vs-popout.png');
  if (fs.existsSync(dashCardPath) && fs.existsSync(popCardPath)) {
    try {
      execFileSync('montage', [dashCardPath, popCardPath, '-geometry', '+8+0', '-tile', '2x1', montagePath], {
        stdio: 'pipe',
      });
    } catch {
      fs.copyFileSync(popCardPath, montagePath);
    }
  } else if (fs.existsSync(popCardPath)) {
    fs.copyFileSync(popCardPath, montagePath);
  }

  if (!fonts.dashboard.bodyFamily.toLowerCase().includes('roboto')) {
    throw new Error(`Dashboard font unexpected: ${fonts.dashboard.bodyFamily}`);
  }
  if (!fonts.popout.bodyFamily.toLowerCase().includes('roboto')) {
    throw new Error(`Pop-out font unexpected: ${fonts.popout.bodyFamily}`);
  }

  const feedOk = await box.evaluate(() => {
    const feed = document.getElementById('box-feed');
    if (!feed) return false;
    const hasChat = !!feed.querySelector('.popout-feed-line--chat');
    const hasEvent = !!feed.querySelector('.popout-feed-line--event');
    const hasRem = !!feed.querySelector('.popout-feed-line--reminder');
    const hasRaven = !!document.querySelector('.popout-raven-text');
    const hasStats = !!document.querySelector('.popout-stat-value');
    const row = document.querySelector('.popout-box-buttons-row');
    const btnCount = row ? row.querySelectorAll('.sound-card').length : 0;
    return hasChat && hasEvent && hasRem && hasRaven && hasStats && btnCount >= 2;
  });
  if (!feedOk) throw new Error('Layout content check failed');

  const landscape = await box.evaluate(() => {
    const r = document.querySelector('.popout-root')?.getBoundingClientRect();
    return r ? r.width > r.height : false;
  });
  if (!landscape) throw new Error('Box is not landscape');

  await app.close();

  const paths = [
    'electron-popout-landscape-default.png',
    'electron-popout-landscape-dark.png',
    'electron-popout-landscape-neon-cyber.png',
    'electron-popout-pin-on.png',
    'electron-popout-pin-off.png',
    'electron-font-dashboard-vs-popout.png',
    'electron-popout-font-metrics.json',
  ].map((f) => path.join(outDir, f));
  console.log('Dashboard UI font (from metrics):', fonts.dashboard.bodyFamily);
  console.log('Artifacts:\n' + paths.join('\n'));
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});