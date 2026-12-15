#!/usr/bin/env node
/**
 * Renders button-cap and macro-cap upgrade prompts for artifact screenshots.
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { chromium } from 'playwright';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const outDir = '/opt/cursor/artifacts';

const css = fs.readFileSync(path.join(root, 'public/styles.css'), 'utf8');
const upgradeJs = fs.readFileSync(path.join(root, 'public/upgrade-prompt.js'), 'utf8');

const baseVars = `
:root {
  --bg-primary: #1a1a1e;
  --bg-tertiary: #2a2a30;
  --text-primary: #f2f2f2;
  --text-secondary: #b8b8c0;
  --border-color: #3a3a42;
  --accent-primary: #7c4dff;
  --accent-secondary: #4fc3f7;
}
body { margin: 24px; font-family: system-ui, sans-serif; background: var(--bg-primary); color: var(--text-primary); }
.wrap { max-width: 640px; }
`;

function pageHtml(mountId, bootScript) {
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><style>${baseVars}${css}</style></head><body><div class="wrap"><div id="${mountId}" class="vd-upgrade-prompt-mount"></div></div>
<script>${upgradeJs}</script>
<script>
window.electronAPI = { isStreamLive: async () => false, licenseOpenPurchaseUrl: async () => ({ success: true }) };
window.vdLicense = {
  getCachedDeckEntitlements: () => ({ licensed: false, maxActiveButtons: 15, maxActiveMacros: 5 }),
  canAddButton: () => false,
  canAddMacro: () => false,
};
document.addEventListener('DOMContentLoaded', async () => { ${bootScript} });
</script></body></html>`;
}

const cases = [
  {
    file: 'upgrade-prompt-button-cap.png',
    html: pageHtml('vd-upgrade-button-cap-mount', 'await window.vdUpgradePrompt.syncButtonCapBanner();'),
  },
  {
    file: 'upgrade-prompt-macro-cap.png',
    html: pageHtml('vd-upgrade-macro-cap-mount', 'await window.vdUpgradePrompt.syncMacroCapBanner();'),
  },
];

fs.mkdirSync(outDir, { recursive: true });

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 720, height: 400 } });

for (const item of cases) {
  await page.setContent(item.html, { waitUntil: 'load' });
  await page.waitForSelector('.vd-upgrade-prompt', { timeout: 8000 });
  await page.waitForTimeout(200);
  await page.screenshot({
    path: path.join(outDir, item.file),
    fullPage: true,
  });
  console.log('Wrote', path.join(outDir, item.file));
}

await browser.close();