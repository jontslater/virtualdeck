#!/usr/bin/env node
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { _electron as electron } from 'playwright';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(__dirname, '..');
const outDir = '/opt/cursor/artifacts';
fs.mkdirSync(outDir, { recursive: true });

const userData = path.join('/tmp', `vd-pr-cap-${process.pid}`);
fs.mkdirSync(userData, { recursive: true });

const app = await electron.launch({
  args: ['.', '--no-sandbox', `--user-data-dir=${userData}`],
  executablePath: path.join(root, 'node_modules', 'electron', 'dist', 'electron'),
  cwd: root,
  env: { ...process.env, ELECTRON_DISABLE_GPU: '1' },
  timeout: 120000,
});

try {
  const page = await app.firstWindow();
  await page.waitForTimeout(3500);
  await page.evaluate(() => {
    try {
      localStorage.setItem('vd_hide_twitch_banner', '1');
    } catch {}
    document.getElementById('vd-twitch-conn-banner')?.remove();
  });

  await page.evaluate(async () => {
    await window.electronAPI.promisesRecapSetConfig({ enabled: true, modelSize: 'tiny', retention: 'after_recap' });
  });

  await page.click('#menu-stream-btn').catch(() => {});
  await page.waitForTimeout(300);
  await page.screenshot({ path: path.join(outDir, 'promises-recap-stream-menu.png') });

  await page.evaluate(() => {
    if (typeof openPreferencesModal === 'function') openPreferencesModal();
  });
  await page.waitForSelector('#promises-recap-preferences-section', { timeout: 10000 });
  await page.locator('#promises-recap-preferences-section').scrollIntoViewIfNeeded();
  await page.waitForTimeout(300);
  await page.screenshot({ path: path.join(outDir, 'promises-recap-settings.png'), fullPage: false });

  await page.evaluate(async () => {
    await window.electronAPI.promisesRecapSetConfig({ enabled: true, paused: false, muted: false });
    const chunks = [
      { text: "I'll play Mario next stream", streamOffsetMs: 60000 },
      { text: 'remind me to shout out Jamie', streamOffsetMs: 120000 },
    ];
    await window.electronAPI.promisesRecapIngestTest(chunks);
    await window.electronAPI.promisesRecapOpenLatest();
  });
  await page.waitForTimeout(1500);

  const menuToggle = page.locator('#menu-stream-promises-recap-toggle');
  if (await menuToggle.count()) {
    await page.evaluate(() => {
      document.getElementById('menu-stream-dropdown')?.classList.remove('hidden');
    });
    await page.waitForTimeout(200);
  }

  await page.evaluate(() => {
    const ind = document.getElementById('promises-recap-toolbar-indicator');
    if (ind) {
      ind.hidden = false;
      ind.classList.add('promises-recap-indicator--active');
    }
  });
  await page.locator('#promises-recap-toolbar-indicator').screenshot({
    path: path.join(outDir, 'promises-recap-live-indicator.png'),
  });

  const recapPage = app.windows().find((w) => w.url().includes('promises-recap-window'));
  if (recapPage) {
    await recapPage.waitForTimeout(800);
    await recapPage.screenshot({ path: path.join(outDir, 'promises-recap-window.png'), fullPage: true });
  }

  console.log('Artifacts written to', outDir);
} finally {
  await app.close();
}