/**
 * Verify dashboard + pop-out skins in real Electron (neon-cyber + purple).
 * Usage: xvfb-run -a node tools/verify-popouts-skins-electron.mjs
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
  let profile = { buttons: [], uiSettings: { masterVolume: 100, theme: 'dark' } };
  if (fs.existsSync(defaultProfilePath)) {
    try {
      profile = JSON.parse(fs.readFileSync(defaultProfilePath, 'utf8'));
    } catch {
      /* keep default */
    }
  }
  profile.buttons = [
    { id: 'skin-demo', name: 'Demo', label: 'Demo', type: 'sound', hotkey: 'F1' },
    { id: 'skin-demo-2', name: 'Hype', label: 'Hype', type: 'sound', hotkey: 'F2' },
  ];
  profile.uiSettings = profile.uiSettings || {};
  profile.uiSettings.theme = 'dark';
  fs.writeFileSync(defaultProfilePath, JSON.stringify(profile, null, 2));
}

async function launchApp() {
  return electron.launch({
    args: ['.', '--no-sandbox'],
    executablePath: path.join(root, 'node_modules', 'electron', 'dist', 'electron'),
    cwd: root,
    env: { ...process.env, ELECTRON_DISABLE_GPU: '1' },
    timeout: 120000,
  });
}

function stitchHorizontal(leftPath, rightPath, outPath) {
  try {
    execFileSync('convert', [leftPath, rightPath, '+append', outPath], { stdio: 'pipe' });
  } catch {
    try {
      execFileSync('magick', ['convert', leftPath, rightPath, '+append', outPath], { stdio: 'pipe' });
    } catch {
      fs.copyFileSync(leftPath, outPath);
    }
  }
}

async function applyThemeToPopouts(page, themeId) {
  await page.evaluate(async (id) => {
    await window.themeManager.applyThemeImmediate(id, { force: true });
    if (window.electronAPI?.popoutsSyncTheme) await window.electronAPI.popoutsSyncTheme();
  }, themeId);
  await page.waitForTimeout(1200);
}

async function waitForPopoutTheme(popout, expectSkin) {
  await popout.waitForFunction(
    (opts) => {
      const theme = document.documentElement.getAttribute('data-theme');
      if (theme !== opts.id) return false;
      if (opts.builtIn) return true;
      return !!document.getElementById('vd-skin-styles');
    },
    expectSkin,
    { timeout: 15000 },
  );
}

async function capturePair(page, app, baseName) {
  const dashPath = path.join(outDir, `${baseName}-dashboard.png`);
  const popPath = path.join(outDir, `${baseName}-popout-buttons.png`);
  const pairPath = path.join(outDir, `${baseName}-dashboard-and-popout.png`);
  await page.setViewportSize({ width: 1100, height: 720 });
  await page.screenshot({
    path: dashPath,
    timeout: 60000,
    animations: 'disabled',
    clip: { x: 0, y: 0, width: 1080, height: 640 },
  });
  const popout = app.windows().find((w) => w.url().includes('popouts/shell.html'));
  if (!popout) throw new Error('Pop-out not found for screenshot');
  await popout.setViewportSize({ width: 300, height: 340 });
  await popout.waitForTimeout(300);
  await popout.screenshot({ path: popPath, timeout: 90000 });
  stitchHorizontal(dashPath, popPath, pairPath);
  return pairPath;
}

async function run() {
  seedProfile();
  const app = await launchApp();
  const page = await app.firstWindow();
  await page.waitForLoadState('load');
  await page.waitForFunction(
    () => window.themeManager && typeof window.themeManager.applyThemeImmediate === 'function',
    { timeout: 25000 },
  );
  await page.waitForTimeout(2000);

  await page.evaluate(async () => {
    const cfg = await window.electronAPI.popoutsGetConfig();
    cfg.entries = cfg.entries.map((e) =>
      e.id === 'buttons'
        ? {
            ...e,
            enabled: true,
            customization: {
              ...(e.customization || {}),
              gridCols: 2,
              gridRows: 2,
              showHotkeys: true,
              buttonIds: ['skin-demo', 'skin-demo-2'],
            },
          }
        : e,
    );
    await window.electronAPI.popoutsSaveConfig(cfg);
    await window.electronAPI.popoutsOpen('buttons');
  });
  await page.waitForTimeout(2500);

  const popout = app.windows().find((w) => w.url().includes('popouts/shell.html'));
  if (!popout) throw new Error('Buttons pop-out not found');

  await applyThemeToPopouts(page, 'minimal-white');
  await waitForPopoutTheme(popout, { id: 'minimal-white' });
  const whitePair = await capturePair(page, app, 'electron-skin-minimal-white');

  await applyThemeToPopouts(page, 'purple');
  await waitForPopoutTheme(popout, { id: 'purple', builtIn: true });
  const purplePair = await capturePair(page, app, 'electron-skin-purple');

  console.log('Artifacts:', { minimalWhite: whitePair, purple: purplePair });
  await app.close();
  console.log('OK: pop-out skins verified (minimal-white + purple)');
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});