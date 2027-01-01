#!/usr/bin/env node
/** Recap window screenshot using monologue ground-truth promises (post–heuristic tuning shape). */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { _electron as electron } from 'playwright';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(__dirname, '..');
const groundTruth = JSON.parse(
  fs.readFileSync(path.join(root, 'test-fixtures', 'promises-stream-monologue.json'), 'utf8'),
);
const outShot = '/opt/cursor/artifacts/promises-recap-e2e-recap-window.png';
fs.mkdirSync(path.dirname(outShot), { recursive: true });

const userData = path.join('/tmp', `vd-pr-e2e-shot-${process.pid}`);
fs.mkdirSync(userData, { recursive: true });

const chunks = groundTruth.promises.map((p, i) => ({
  text: p.phrase,
  streamOffsetMs: (p.segmentIndex ?? i) * 45000,
}));

const app = await electron.launch({
  args: ['.', '--no-sandbox', `--user-data-dir=${userData}`],
  executablePath: path.join(root, 'node_modules', 'electron', 'dist', 'electron'),
  cwd: root,
  env: { ...process.env, ELECTRON_DISABLE_GPU: '1' },
  timeout: 120000,
});

try {
  const page = await app.firstWindow();
  await page.waitForTimeout(3000);
  await page.evaluate(() => {
    try {
      localStorage.setItem('vd_hide_twitch_banner', '1');
    } catch {}
    document.getElementById('vd-twitch-conn-banner')?.remove();
  });
  await page.evaluate(async (c) => {
    await window.electronAPI.promisesRecapSetConfig({
      enabled: true,
      modelSize: 'tiny',
      retention: 'after_recap',
    });
    await window.electronAPI.promisesRecapIngestTest(c);
    await window.electronAPI.promisesRecapOpenLatest();
  }, chunks);
  await page.waitForTimeout(1200);
  const recapPage = app.windows().find((w) => w.url().includes('promises-recap-window'));
  if (!recapPage) throw new Error('recap window missing');
  await recapPage.waitForSelector('#pr-list .pr-item', { timeout: 15000 });
  await recapPage.screenshot({ path: outShot, fullPage: true });
  console.log('Wrote', outShot);
} finally {
  await app.close();
}