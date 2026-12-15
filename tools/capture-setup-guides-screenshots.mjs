import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { chromium } from 'playwright';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(__dirname, '..');
const outDir = '/opt/cursor/artifacts';

const css = fs.readFileSync(path.join(root, 'public', 'styles.css'), 'utf8');

const shell = (body) => `<!DOCTYPE html>
<html data-theme="dark">
<head><meta charset="utf-8" />
<style>
:root {
  --bg-primary: #1a1a2e;
  --bg-secondary: #16213e;
  --bg-tertiary: #0f3460;
  --text-primary: #eaeaea;
  --text-secondary: #a8b2c1;
  --accent: #e94560;
}
body { margin: 0; background: #12121c; font-family: Segoe UI, sans-serif; padding: 48px; }
${css}
</style></head>
<body>${body}</body></html>`;

const preferencesDiscordField = `
<div class="modal-content preferences-modal-content" style="width:560px;background:var(--bg-primary);border-radius:12px;padding:0 20px 24px;">
  <div class="modal-header"><h2>Preferences</h2></div>
  <div class="preferences-content">
    <div class="preferences-section">
      <h3>Discord Integration</h3>
      <div class="preference-item">
        <div class="preference-label-row">
          <label for="discord-webhook-url">Webhook URL (Recommended)</label>
          <button type="button" class="vd-need-help-link" data-help-guide="discord-webhook-url">Need help?</button>
        </div>
        <input type="text" id="discord-webhook-url" class="preference-input" value="https://discord.com/api/webhooks/…" />
        <small>Posts clips and macro messages to one Discord channel. You need Manage Webhooks on that server.</small>
        <div class="preference-inline-actions">
          <button type="button" id="discord-webhook-test-btn" class="preference-button">Test webhook</button>
        </div>
      </div>
    </div>
  </div>
</div>`;

fs.mkdirSync(outDir, { recursive: true });

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 900, height: 420 } });
await page.setContent(shell(preferencesDiscordField), { waitUntil: 'load' });
await page.locator('.preference-item').screenshot({
  path: path.join(outDir, 'discord-webhook-need-help-link.png'),
});

await browser.close();
console.log('Wrote', path.join(outDir, 'discord-webhook-need-help-link.png'));