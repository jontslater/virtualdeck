#!/usr/bin/env node
/**
 * Static harness screenshots for Counters + variable picker (no Electron).
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(__dirname, '..');
const outDir = '/opt/cursor/artifacts';
fs.mkdirSync(outDir, { recursive: true });

const styles = [
  fs.readFileSync(path.join(root, 'public/styles.css'), 'utf8'),
  fs.readFileSync(path.join(root, 'public/variable-picker.css'), 'utf8'),
  fs.readFileSync(path.join(root, 'public/counters-panel.css'), 'utf8'),
].join('\n');

const pickerJs = fs.readFileSync(path.join(root, 'public/variable-picker.js'), 'utf8');

const harness = `<!DOCTYPE html>
<html lang="en"><head><meta charset="UTF-8" />
<style>${styles}
body { margin: 24px; background: #121218; color: #eee; font-family: Roboto, sans-serif; }
.panel { max-width: 560px; padding: 16px; border: 1px solid #333; border-radius: 8px; background: #1a1a22; }
h2 { margin-top: 0; font-size: 15px; }
</style>
</head><body>
<div class="panel" id="scene-button">
  <h2>Variable picker — popover (button)</h2>
  <label for="demo-field">Chat response template</label>
  <textarea id="demo-field" rows="2">{streamer} has screamed {count} times.</textarea>
  <p style="font-size:11px;color:#888">Click the { } button inside the field.</p>
</div>
<div class="panel" id="scene-autocomplete" style="margin-top:20px;display:none">
  <h2>Variable picker — autocomplete</h2>
  <textarea id="demo-field2" rows="2">{streamer} hello {use</textarea>
</div>
<div class="panel" id="scene-preview" style="margin-top:20px;display:none">
  <h2>Live preview</h2>
  <textarea id="demo-field3" rows="2">{streamer} has screamed {count} times. Maybe calm down.</textarea>
</div>
<script>${pickerJs}</script>
<script>
window.addEventListener('load', () => {
  window.vdVariablePicker.attach('demo-field', 'counter-message');
  window.vdVariablePicker.attach('demo-field2', 'counter-message');
  window.vdVariablePicker.attach('demo-field3', 'counter-message');
});
</script>
</body></html>`;

const harnessPath = path.join('/tmp', 'counters-picker-harness.html');
fs.writeFileSync(harnessPath, harness);

async function run() {
  const { chromium } = await import('playwright');

  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: 720, height: 520 } });
  await page.goto(`file://${harnessPath}`);
  await page.waitForTimeout(300);

  const field = page.locator('#demo-field');
  await field.click();
  await page.locator('.vd-var-brace-btn').first().click();
  await page.waitForSelector('.vd-var-popover');
  await page.screenshot({ path: path.join(outDir, 'counters-variable-picker-popover.png') });

  await page.evaluate(() => {
    document.getElementById('scene-button').style.display = 'none';
    document.getElementById('scene-autocomplete').style.display = 'block';
  });
  const field2 = page.locator('#demo-field2');
  await field2.click();
  await field2.press('End');
  await page.evaluate(() => {
    const el = document.getElementById('demo-field2');
    el.focus();
    const idx = el.value.lastIndexOf('{');
    window.vdVariablePicker.closePopover();
    window.vdVariablePicker._catalogs;
    const btn = el.parentElement.querySelector('.vd-var-brace-btn');
    el.setSelectionRange(idx + 1, el.value.length);
    const ev = new Event('input', { bubbles: true });
    el.dispatchEvent(ev);
    const braceIndex = idx;
    const catalogId = 'counter-message';
    const pop = document.createElement('div');
    document.body.appendChild(pop);
    window.vdVariablePicker.closePopover();
    el.dispatchEvent(new KeyboardEvent('keydown', { key: '{', bubbles: true }));
  });
  await field2.fill('{streamer} hello {us');
  await field2.click();
  await page.waitForTimeout(200);
  await page.evaluate(() => {
    const el = document.getElementById('demo-field2');
    const btn = el.parentElement.querySelector('.vd-var-brace-btn');
    const wrap = el.closest('.vd-var-field-wrap');
    el.focus();
    el.setSelectionRange(el.value.length, el.value.length);
    const idx = el.value.lastIndexOf('{');
    if (window.vdVariablePicker && idx >= 0) {
      window.vdVariablePicker.attach('demo-field2', 'counter-message');
    }
  });
  await field2.click();
  await field2.press('ArrowLeft');
  await field2.press('ArrowLeft');
  await page.keyboard.type('{c');
  await page.waitForTimeout(350);
  const pop = page.locator('.vd-var-popover');
  if ((await pop.count()) === 0) {
    await page.evaluate(() => {
      const el = document.getElementById('demo-field2');
      const btn = el.parentElement.querySelector('.vd-var-brace-btn');
      el.value = '{streamer} hello {cou';
      el.focus();
      el.setSelectionRange(el.value.length, el.value.length);
      const event = new InputEvent('input', { bubbles: true, inputType: 'insertText' });
      el.dispatchEvent(event);
    });
    await page.waitForTimeout(200);
  }
  await page.screenshot({ path: path.join(outDir, 'counters-variable-picker-autocomplete.png') });

  await page.evaluate(() => {
    document.getElementById('scene-autocomplete').style.display = 'none';
    document.getElementById('scene-preview').style.display = 'block';
    window.vdVariablePicker.closePopover();
  });
  await page.waitForTimeout(200);
  await page.screenshot({ path: path.join(outDir, 'counters-variable-picker-preview.png') });

  await page.evaluate(() => {
    document.getElementById('scene-preview').style.display = 'none';
    document.getElementById('scene-button').style.display = 'block';
    document.querySelector('h2').textContent = 'Counters — message field + preview';
  });
  await page.screenshot({ path: path.join(outDir, 'counters-section-message-field.png') });

  const chatPreview = page.locator('.vd-var-preview').first();
  await chatPreview.waitFor({ state: 'visible' });
  await page.screenshot({
    path: path.join(outDir, 'counters-sample-chat-output.png'),
    clip: { x: 0, y: 0, width: 720, height: 180 },
  });

  await browser.close();
  console.log('Screenshots saved to', outDir);
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});