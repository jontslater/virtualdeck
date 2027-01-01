#!/usr/bin/env node
/**
 * Smoke: promises recap menu toggle + recap window IPC (Linux CI / dev).
 */
import { _electron as electron } from 'playwright';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(__dirname, '..');

const app = await electron.launch({
  args: [root],
  env: { ...process.env, ELECTRON_DISABLE_SECURITY_WARNINGS: '1' },
});

try {
  const page = await app.firstWindow();
  await page.waitForTimeout(4000);
  await page.evaluate(async () => {
    const api = window.electronAPI;
    if (!api?.promisesRecapSetConfig) throw new Error('promisesRecap API missing');
    await api.promisesRecapSetConfig({ enabled: true });
    const cfg = await api.promisesRecapGetConfig();
    if (!cfg.enabled) throw new Error('toggle failed');
    const chunks = [
      { text: "I'll play Zelda next stream", streamOffsetMs: 1000 },
      { text: 'remind me to shout out Alex', streamOffsetMs: 5000 },
    ];
    const recap = await api.promisesRecapIngestTest?.(chunks);
    if (!recap?.items?.length) throw new Error('recap empty');
    await api.promisesRecapOpenLatest?.();
  });
  await page.waitForTimeout(2000);
  const windows = app.windows();
  const recapWin = windows.find((w) => w.url().includes('promises-recap-window'));
  if (!recapWin) throw new Error('recap window did not open');
  console.log('promises-recap-smoke OK');
} finally {
  await app.close();
}