#!/usr/bin/env node
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const outDir = '/opt/cursor/artifacts';
const htmlPath = path.join(root, 'public/index.html');
const html = fs.readFileSync(htmlPath, 'utf8');
const start = html.indexOf('id="counters-panel-modal"');
const end = html.indexOf('<!-- Raid Favorites Modal -->');
const modalChunk = html.slice(start - 4, end);
const styles = [
  fs.readFileSync(path.join(root, 'public/styles.css'), 'utf8'),
  fs.readFileSync(path.join(root, 'public/counters-panel.css'), 'utf8'),
  fs.readFileSync(path.join(root, 'public/variable-picker.css'), 'utf8'),
].join('\n');

const harness = `<!DOCTYPE html><html><head><meta charset="UTF-8" />
<link href="https://fonts.googleapis.com/css2?family=Roboto:wght@400;500&display=swap" rel="stylesheet" />
<style>
${styles}
body { margin:0; background:#121218; min-height:100vh; font-family:Roboto,sans-serif; }
#counters-panel-modal { display:flex!important; position:fixed; inset:0; align-items:center; justify-content:center; background:rgba(0,0,0,.55); z-index:99; }
#counters-panel-modal.hidden { display:flex!important; }
.alert-widget-content { max-height:90vh; overflow:auto; }
.counter-list-btn { width:100%; text-align:left; cursor:pointer; }
</style></head><body>
<div ${modalChunk}
<script src="file://${path.join(root, 'public/variable-picker.js')}"></script>
<script src="file://${path.join(root, 'public/counters-panel.js')}"></script>
<script>
window.electronAPI = { disableHotkeys(){}, loadCounters: async () => ({
  counters: [
    { id:'1', name:'Scream', command:'scream', count: 12, enabled:true,
      messageTemplate:'{streamer} has screamed {count} times. Maybe you could calm down.',
      rewardName:'SCREAM', perUserCooldownSeconds:30, globalCooldownSeconds:0 },
    { id:'2', name:'Hydrate sip', command:'sip', count: 4, enabled:true, messageTemplate:'{user} hydrated! Count: {count}' }
  ],
  cooldowns:{global:{},perUser:{}}
}), saveCounters: async () => true, onCountersUpdated: () => {} };
document.addEventListener('DOMContentLoaded', () => {
  if (window.vdVariablePicker) window.vdVariablePicker.attach('counters-message-template','counter-message');
  if (window.vdCountersPanel) window.vdCountersPanel.openPanel();
  setTimeout(() => { const b=document.querySelector('.counter-list-btn'); if(b) b.click(); }, 100);
});
</script></body></html>`;

const harnessFile = '/tmp/counters-panel-harness.html';
fs.writeFileSync(harnessFile, harness);

const { chromium } = await import('playwright');
const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 960, height: 720 } });
await page.goto(`file://${harnessFile}`);
await page.waitForTimeout(600);
await page.screenshot({ path: path.join(outDir, 'counters-section-ui.png'), fullPage: true });
await browser.close();
console.log('Saved counters-section-ui.png');