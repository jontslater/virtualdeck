import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { chromium } from 'playwright';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(__dirname, '..');
const outDir = '/opt/cursor/artifacts';
const guideImageDir = path.join(root, 'public', 'data', 'guide-images');

const css = fs.readFileSync(path.join(root, 'public', 'styles.css'), 'utf8');
const guidesJson = JSON.parse(
  fs.readFileSync(path.join(root, 'public', 'data', 'setup-guides.json'), 'utf8'),
);
const discordGuide = guidesJson.guides.find((g) => g.id === 'discord-webhook-url');

function shell(body) {
  return `<!DOCTYPE html>
<html data-theme="dark">
<head><meta charset="utf-8" />
<style>
:root {
  --bg-primary: #1a1a2e;
  --bg-secondary: #16213e;
  --bg-tertiary: #0f3460;
  --text-primary: #eaeaea;
  --text-secondary: #a8b2c1;
  --text-tertiary: #7a8699;
  --accent: #e94560;
  --border-color: #2a2a4a;
}
body { margin: 0; background: #12121c; font-family: Segoe UI, sans-serif; }
${css}
.setup-guide-modal-shell { display: flex !important; }
.capture-discord-scene { position: relative; min-height: 720px; width: 100%; }
#capture-preferences-backdrop { position: fixed; inset: 0; display: flex; align-items: center; justify-content: flex-start; padding-left: 48px; background: rgba(0,0,0,.55); z-index: 5000; }
#setup-guide-modal.capture-guide-layer { z-index: 5100; justify-content: flex-end; padding-right: 48px; }
#preferences-modal { position: static; background: transparent; }
</style></head>
<body>${body}</body></html>`;
}

function renderGuideBody(guide) {
  if (!guide) return '';
  let html = `<p class="setup-guide-summary">${guide.summary}</p><ol class="setup-guide-steps">`;
  for (const step of guide.steps) {
    html += `<li>${step.text}</li>`;
  }
  html += '</ol>';
  return html;
}

const preferencesSnippet = `
<div id="preferences-modal">
  <div class="modal-content preferences-modal-content" style="width:560px;max-width:92vw;padding:0 20px 20px;background:var(--bg-primary);border-radius:12px;">
    <div class="modal-header"><h2>Preferences</h2></div>
    <div class="preferences-content">
      <div class="preferences-section">
        <h3>Discord Integration</h3>
        <div class="preference-item">
          <div class="preference-label-row">
            <label for="discord-webhook-url">Webhook URL (Recommended)</label>
            <button type="button" class="vd-setup-guide-link">How do I get this?</button>
          </div>
          <input type="text" id="discord-webhook-url" class="preference-input" value="https://discord.com/api/webhooks/…" />
          <small>Posts clips and macro messages to one Discord channel.</small>
          <div class="preference-inline-actions">
            <button type="button" class="preference-button">Test webhook</button>
          </div>
        </div>
      </div>
    </div>
  </div>
</div>`;

const byCategory = new Map();
for (const g of guidesJson.guides) {
  const cat = g.category || 'Other';
  if (!byCategory.has(cat)) byCategory.set(cat, []);
  byCategory.get(cat).push(g);
}
let listHtml = '';
for (const [cat, items] of [...byCategory.entries()].sort((a, b) => a[0].localeCompare(b[0]))) {
  listHtml += `<section class="setup-guides-list-category"><h3>${cat}</h3><ul>`;
  for (const g of items.sort((a, b) => a.title.localeCompare(b.title))) {
    listHtml += `<li><button type="button" class="setup-guides-list-link">${g.title}</button><span class="setup-guides-list-summary">${g.summary || ''}</span></li>`;
  }
  listHtml += '</ul></section>';
}

fs.mkdirSync(outDir, { recursive: true });
fs.mkdirSync(guideImageDir, { recursive: true });

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });

const guideOpenPage = shell(`
<div class="capture-discord-scene">
  <div id="capture-preferences-backdrop">${preferencesSnippet}</div>
  <div id="setup-guide-modal" class="setup-guide-modal-shell capture-guide-layer">
    <div class="modal-content placeholders-guide-content setup-guide-modal-content" style="width:640px;max-width:52vw;">
      <div class="modal-header">
        <h2 id="setup-guide-title">${discordGuide.title}</h2>
        <button class="modal-close">✕</button>
      </div>
      <div class="placeholders-guide-body setup-guide-body">${renderGuideBody(discordGuide)}</div>
      <div class="setup-guide-footer">
        <button type="button" class="preference-button">Test webhook</button>
      </div>
    </div>
  </div>
</div>
`);

await page.setContent(guideOpenPage, { waitUntil: 'load' });
await page.screenshot({
  path: path.join(outDir, 'setup-guide-discord-from-field.png'),
});
await page.locator('#preferences-modal .preferences-modal-content').screenshot({
  path: path.join(guideImageDir, 'discord-preferences-field.png'),
});

const listPage = shell(`
<div id="setup-guides-list-modal" class="setup-guide-modal-shell">
  <div class="modal-content placeholders-guide-content setup-guides-list-content">
    <div class="modal-header"><h2>Setup Guides</h2><button class="modal-close">✕</button></div>
    <div class="placeholders-guide-body setup-guides-list-scroll">
      <p class="setup-guides-list-intro">Short step-by-step help for Twitch, Discord, OBS overlays, macros, and Raven AI.</p>
      <div id="setup-guides-list">${listHtml}</div>
    </div>
  </div>
</div>`);

await page.setContent(listPage, { waitUntil: 'load' });
await page.setViewportSize({ width: 1100, height: 640 });
const listScroll = page.locator('.setup-guides-list-scroll');
await listScroll.evaluate((el) => {
  el.scrollTop = el.scrollHeight - el.clientHeight;
});
await page.locator('#setup-guides-list-modal .setup-guides-list-content').screenshot({
  path: path.join(outDir, 'setup-guides-list.png'),
});

await browser.close();
console.log('Wrote artifacts to', outDir, 'and', guideImageDir);