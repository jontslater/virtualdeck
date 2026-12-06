/**
 * Capture proof screenshots: dashboard + pop-outs with two distinct skins.
 * Usage: xvfb-run -a node tools/capture-popout-skin-artifacts.mjs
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

const SKINS = [
  {
    id: 'minimal-white',
    label: 'minimal-white',
    mainBgHint: /#fff|255,\s*255,\s*255/i,
    popRootHint: /#f8f9fa|248,\s*249,\s*250/i,
  },
  {
    id: 'neon-cyber',
    label: 'neon-cyber',
    mainBgHint: /#0a0a0f|10,\s*10,\s*15/i,
    popAccentHint: /#00ffff|0,\s*255,\s*255/i,
  },
];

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

async function dismissTwitchBanner(page) {
  await page.evaluate(() => {
    try {
      localStorage.setItem('vd_hide_twitch_banner', '1');
    } catch (e) {}
    const b = document.getElementById('vd-twitch-conn-banner');
    if (b) b.remove();
  });
}

async function waitForThemeSystem(page) {
  await page.waitForFunction(
    () =>
      window.themeManager &&
      typeof window.themeManager.applyThemeImmediate === 'function' &&
      (window.themeManager.availableSkins || []).length >= 2,
    { timeout: 30000 },
  );
}

async function applyThemeEverywhere(page, themeId) {
  await page.evaluate(async (id) => {
    await window.themeManager.applyThemeImmediate(id, { force: true });
    if (window.electronAPI?.popoutsSyncTheme) await window.electronAPI.popoutsSyncTheme();
  }, themeId);
  await page.waitForTimeout(1500);
}

function readThemeMetrics(target) {
  return target.evaluate(() => {
    const root = document.documentElement;
    const cs = getComputedStyle(root);
    const bodyCs = getComputedStyle(document.body);
    const popRoot = document.querySelector('.popout-root');
    const popCs = popRoot ? getComputedStyle(popRoot) : null;
    const card = document.querySelector('.sound-card');
    const cardCs = card ? getComputedStyle(card) : null;
    return {
      dataTheme: root.getAttribute('data-theme'),
      hasSkinStyle: !!document.getElementById('vd-skin-styles'),
      bgPrimary: cs.getPropertyValue('--bg-primary').trim(),
      bodyBg: bodyCs.backgroundColor,
      popRootBg: popCs ? popCs.backgroundColor : null,
      cardBorder: cardCs ? cardCs.borderTopColor : null,
      cardColor: cardCs ? cardCs.color : null,
    };
  });
}

function assertSkinMetrics(metrics, spec, where) {
  if (metrics.dataTheme !== spec.id) {
    throw new Error(`${where}: data-theme expected ${spec.id}, got ${metrics.dataTheme}`);
  }
  if (!spec.builtIn && !metrics.hasSkinStyle) {
    throw new Error(`${where}: missing #vd-skin-styles for skin ${spec.id}`);
  }
  const blob = JSON.stringify(metrics);
  if (spec.mainBgHint && !spec.mainBgHint.test(blob)) {
    throw new Error(`${where}: main skin colors unexpected for ${spec.id}: ${blob}`);
  }
  if (spec.popRootHint && metrics.popRootBg && !spec.popRootHint.test(metrics.popRootBg)) {
    throw new Error(`${where}: pop-out root bg unexpected for ${spec.id}: ${metrics.popRootBg}`);
  }
  if (spec.popAccentHint && metrics.cardBorder && !spec.popAccentHint.test(metrics.cardBorder)) {
    throw new Error(`${where}: card border unexpected for ${spec.id}: ${metrics.cardBorder}`);
  }
}

async function openPopouts(page) {
  await page.evaluate(async () => {
    const cfg = await window.electronAPI.popoutsGetConfig();
    const customize = {
      gridCols: 2,
      gridRows: 2,
      showHotkeys: true,
      buttonIds: ['skin-demo', 'skin-demo-2'],
    };
    cfg.entries = cfg.entries.map((e) => {
      if (e.id === 'buttons') return { ...e, enabled: true, customization: { ...(e.customization || {}), ...customize } };
      if (e.id === 'chat' || e.id === 'stats') return { ...e, enabled: true };
      return e;
    });
    await window.electronAPI.popoutsSaveConfig(cfg);
    await window.electronAPI.popoutsOpen('buttons');
    await window.electronAPI.popoutsOpen('chat');
  });
  await page.waitForTimeout(3000);
}

function findPopout(app, idPart) {
  return app.windows().find((w) => {
    const u = w.url();
    return u.includes('popouts/shell.html') && u.includes(idPart);
  });
}

async function layoutWindowsForCapture(app) {
  await app.evaluate(async ({ BrowserWindow }) => {
    const all = BrowserWindow.getAllWindows();
    const urlOf = (w) => w.webContents.getURL();
    const mainWin = all.find((w) => {
      const u = urlOf(w);
      return !u.includes('popouts/') && !u.includes('mic-monitor');
    });
    const popouts = all.filter((w) => urlOf(w).includes('popouts/shell.html'));
    const pick = (id) => popouts.find((w) => urlOf(w).includes(`id=${id}`));
    if (mainWin) mainWin.setBounds({ x: 0, y: 0, width: 1020, height: 740 });
    const btn = pick('buttons');
    const chat = pick('chat');
    if (btn) btn.setBounds({ x: 1030, y: 0, width: 360, height: 400 });
    if (chat) chat.setBounds({ x: 1030, y: 410, width: 360, height: 340 });
  });
  await new Promise((r) => setTimeout(r, 400));
}

function montageHorizontal(paths, outPath) {
  const existing = paths.filter((p) => fs.existsSync(p));
  if (existing.length < 2) {
    fs.copyFileSync(existing[0] || paths[0], outPath);
    return;
  }
  execFileSync('convert', [...existing, '+append', outPath], { stdio: 'pipe' });
}

async function screenshotRegion(page, selector, filePath) {
  const loc = page.locator(selector).first();
  await loc.waitFor({ state: 'visible', timeout: 15000 });
  await loc.screenshot({ path: filePath, timeout: 30000, animations: 'disabled' });
}

async function captureSkinSet(page, app, spec) {
  await dismissTwitchBanner(page);
  await applyThemeEverywhere(page, spec.id);

  const buttonsPop = findPopout(app, 'buttons');
  const chatPop = findPopout(app, 'chat');
  if (!buttonsPop || !chatPop) throw new Error('Pop-out windows missing');

  for (const pop of [buttonsPop, chatPop]) {
    await pop.evaluate(async (skinId) => {
      if (window.vdPopoutTheme && window.popoutAPI) {
        await window.vdPopoutTheme.applyTheme(skinId, window.popoutAPI);
      }
    }, spec.id);
  }
  await page.waitForTimeout(400);

  await buttonsPop.waitForFunction(
    (id) =>
      document.documentElement.getAttribute('data-theme') === id &&
      !!document.getElementById('vd-skin-styles'),
    spec.id,
    { timeout: 20000 },
  );

  const mainMetrics = await readThemeMetrics(page);
  const btnMetrics = await readThemeMetrics(buttonsPop);
  const chatMetrics = await readThemeMetrics(chatPop);
  assertSkinMetrics(mainMetrics, spec, 'main');
  assertSkinMetrics(btnMetrics, spec, 'buttons pop-out');
  assertSkinMetrics(chatMetrics, spec, 'chat pop-out');

  await layoutWindowsForCapture(app);
  const tag = spec.label;
  const dashGrid = path.join(outDir, `electron-skin-${tag}-dashboard-grid.png`);
  const dashMain = path.join(outDir, `electron-skin-${tag}-dashboard-main.png`);
  const popBtn = path.join(outDir, `electron-skin-${tag}-popout-buttons.png`);
  const popChat = path.join(outDir, `electron-skin-${tag}-popout-chat.png`);
  const composite = path.join(outDir, `electron-skin-${tag}-dashboard-and-popouts.png`);

  await screenshotRegion(page, '#sound-grid', dashGrid);
  await screenshotRegion(page, '.main-content', dashMain);
  await buttonsPop.screenshot({ path: popBtn, timeout: 30000, animations: 'disabled' });
  await chatPop.screenshot({ path: popChat, timeout: 30000, animations: 'disabled' });
  montageHorizontal([dashMain, popBtn, popChat], composite);

  return { composite, dashGrid, popBtn, popChat, mainMetrics, btnMetrics };
}

async function run() {
  seedProfile();
  const app = await launchApp();
  const page = await app.firstWindow();
  await page.waitForLoadState('domcontentloaded');
  await waitForThemeSystem(page);
  await dismissTwitchBanner(page);
  await page.waitForTimeout(1200);

  await openPopouts(page);

  const results = {};
  for (const spec of SKINS) {
    results[spec.label] = await captureSkinSet(page, app, spec);
    console.log(`OK skin ${spec.label}:`, results[spec.label].composite);
  }

  await app.close();
  console.log('Artifacts:', results);
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});