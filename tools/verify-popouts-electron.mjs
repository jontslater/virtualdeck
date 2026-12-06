/**
 * Real Electron (xvfb) verification for pop-out hotkey badges + preferences header.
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
    { id: 'demo-long', name: 'Long', label: 'Long', type: 'sound', hotkey: 'Ctrl+Shift+Alt+F12' },
    { id: 'demo-pg', name: 'Scroll', label: 'Scroll', type: 'sound', hotkey: 'Page Down' },
    { id: 'demo-nohk', name: 'Plain', label: 'Plain', type: 'sound' },
  ];
  profile.buttons = samples;
  fs.writeFileSync(defaultProfilePath, JSON.stringify(profile, null, 2));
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
    timeout: 120000,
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

async function openPreferencesAtTop(page) {
  await dismissTwitchBanner(page);
  await page.evaluate(() => {
    if (typeof openPreferencesModal === 'function') openPreferencesModal();
  });
  await page.waitForSelector('#preferences-modal:not(.hidden)', { timeout: 15000 });
  await page.evaluate(() => {
    const modal = document.getElementById('preferences-modal');
    const panel = modal && modal.querySelector('.preferences-modal-content');
    const body = modal && modal.querySelector('.preferences-content');
    if (panel) panel.scrollTop = 0;
    if (body) body.scrollTop = 0;
  });
  await page.waitForTimeout(200);
}

async function assertHotkeysFullyVisible(popout) {
  const info = await popout.evaluate(() => {
    const badges = Array.from(document.querySelectorAll('.popout-btn-hotkey'));
    return badges.map((badge) => {
      const words = Array.from(badge.querySelectorAll('.popout-hk-word')).map((w) => w.textContent);
      const full = badge.title || words.join('+');
      const truncated = words.some((w, i) => {
        const el = badge.querySelectorAll('.popout-hk-word')[i];
        return el && el.scrollWidth > el.clientWidth + 1;
      });
      const style = window.getComputedStyle(badge);
      return {
        full,
        words,
        truncated,
        textOverflow: style.textOverflow,
        hasEllipsis: (badge.textContent || '').includes('…') || (badge.textContent || '').includes('...'),
      };
    });
  });
  for (const row of info) {
    if (row.truncated || row.hasEllipsis) {
      throw new Error(`Hotkey badge truncated: ${JSON.stringify(row)}`);
    }
    if (row.full.includes('Ctrl+Shift+1') && !row.words.includes('Ctrl')) {
      throw new Error('Ctrl+Shift+1 words missing');
    }
  }
  return info;
}

async function run() {
  seedDeckHotkeys();

  const app = await launchApp();
  const page = await app.firstWindow();
  await page.waitForLoadState('load');
  await page.waitForTimeout(2500);
  await dismissTwitchBanner(page);

  await openPreferencesAtTop(page);
  const headingText = await page.locator('#preferences-modal .modal-header h2').innerText();
  if (!/^Preferences$/i.test(headingText.trim())) {
    throw new Error(`Preferences heading wrong: "${headingText}"`);
  }
  const prefsPanel = page.locator('#preferences-modal .preferences-modal-content');
  await prefsPanel.screenshot({
    path: path.join(outDir, 'electron-preferences-heading.png'),
    animations: 'disabled',
  });

  await page.locator('#popouts-manager-section').scrollIntoViewIfNeeded();
  await page.waitForSelector('#popouts-manager-list .popouts-manager-row', { timeout: 15000 });
  await prefsPanel.screenshot({
    path: path.join(outDir, 'electron-popout-manager.png'),
    animations: 'disabled',
  });

  await page.evaluate(async () => {
    const cfg = await window.electronAPI.popoutsGetConfig();
    cfg.entries = cfg.entries.map((e) => {
      if (e.id === 'buttons') {
        return {
          ...e,
          enabled: true,
          customization: {
            ...(e.customization || {}),
            gridCols: 3,
            gridRows: 3,
            showHotkeys: true,
            buttonIds: [],
          },
        };
      }
      return e;
    });
    cfg.dockCombined = true;
    await window.electronAPI.popoutsSaveConfig(cfg);
    await window.electronAPI.popoutsOpen('buttons');
  });
  await page.waitForTimeout(2500);

  let popout = app.windows().find(
    (w) =>
      w.url().includes('popouts/docked-shell.html') || w.url().includes('popouts/shell.html'),
  );
  if (!popout) throw new Error('Pop-out box not found');

  await popout.setViewportSize({ width: 420, height: 480 });
  await popout.waitForSelector('.popout-btn-hotkey', { timeout: 10000 });
  await popout.waitForTimeout(400);

  const hotkeyInfo = await assertHotkeysFullyVisible(popout);
  console.log('Badges:', JSON.stringify(hotkeyInfo, null, 2));

  await popout.screenshot({
    path: path.join(outDir, 'electron-popout-buttons-hotkeys.png'),
  });

  const wordsPg = hotkeyInfo.find((r) => r.full === 'Page Down');
  if (!wordsPg || !wordsPg.words.includes('Page') || !wordsPg.words.includes('Down')) {
    throw new Error('Page Down badge words wrong');
  }
  const wordsLong = hotkeyInfo.find((r) => r.full.includes('Ctrl+Shift+Alt+F12'));
  if (!wordsLong || wordsLong.words.length < 4) {
    throw new Error('Long combo badge missing words');
  }

  await app.close();
  console.log('OK: preferences heading + hotkey badges verified');
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});