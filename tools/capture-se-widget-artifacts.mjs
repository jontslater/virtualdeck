#!/usr/bin/env node
/**
 * Captures SE widget import UI screenshot + 1920x1080 overlay demo video.
 */
import fs from 'fs';
import http from 'http';
import path from 'path';
import { fileURLToPath, pathToFileURL } from 'url';
import { createRequire } from 'module';
import { chromium } from 'playwright';
import { WebSocketServer } from 'ws';

const require = createRequire(import.meta.url);
const { createSeWidgetService } = require('../lib/se-widget-service');

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(__dirname, '..');
const outDir = process.env.VD_ARTIFACT_DIR || '/opt/cursor/artifacts';
const sampleDir = path.join(root, 'examples', 'se-widgets', 'sample-goal-bar');
const tmpUser = fs.mkdtempSync(path.join('/tmp', 'vd-se-cap-'));

fs.mkdirSync(outDir, { recursive: true });

const service = createSeWidgetService({
  userDataPath: tmpUser,
  bundledSampleDir: sampleDir,
  getEntitlements: () => ({ licensed: true }),
});
service.ensureSampleInstalled();

const overlayClients = new Set();
const overlayRegistry = new Map();

function sendInit(ws) {
  ws.send(
    JSON.stringify({
      type: 'seWidgetInit',
      load: service.buildLoadPayload({ username: 'demo', displayName: 'Demo' }),
      kvStore: service.getKvStore(),
    }),
  );
}

const server = http.createServer((req, res) => {
  const url = new URL(req.url || '/', 'http://127.0.0.1');
  if (url.pathname === '/se-widget') {
    res.writeHead(200, { 'Content-Type': 'text/html' });
    res.end(service.buildHostHtml(undefined, { previewBackground: '#0d0d14' }));
    return;
  }
  if (url.pathname.startsWith('/api/se-widget/store/')) {
    const key = decodeURIComponent(url.pathname.slice('/api/se-widget/store/'.length));
    if (req.method === 'GET') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ value: service.getKvStore()[key] ?? null }));
      return;
    }
    if (req.method === 'POST') {
      let body = '';
      req.on('data', (c) => {
        body += c;
      });
      req.on('end', () => {
        const parsed = body ? JSON.parse(body) : {};
        service.handleKvStoreSet(overlayClients, overlayRegistry, key, parsed.value);
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ ok: true }));
      });
      return;
    }
  }
  res.writeHead(404);
  res.end('not found');
});

const wss = new WebSocketServer({ server });
wss.on('connection', (ws, req) => {
  const u = new URL(req.url || '/', 'http://127.0.0.1');
  const name = u.searchParams.get('overlay') || 'main';
  ws.overlayName = name;
  overlayClients.add(ws);
  if (!overlayRegistry.has(name)) overlayRegistry.set(name, new Set());
  overlayRegistry.get(name).add(ws);
  if (name === 'se-widget') sendInit(ws);
});

await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const port = server.address().port;
const base = `http://127.0.0.1:${port}`;

const panelCss = fs.readFileSync(path.join(root, 'public/se-widget-panel.css'), 'utf8');
const panelJs = fs.readFileSync(path.join(root, 'public/se-widget-panel.js'), 'utf8');
const styles = fs.readFileSync(path.join(root, 'public/styles.css'), 'utf8');
const indexHtml = fs.readFileSync(path.join(root, 'public/index.html'), 'utf8');
const panelStart = indexHtml.indexOf('id="se-widget-panel-modal"');
const panelEnd = indexHtml.indexOf('<!-- Raid Favorites Modal -->', panelStart);
const panelMarkup = indexHtml.slice(indexHtml.lastIndexOf('<div', panelStart), panelEnd);

const panelState = service.getPanelState();

const panelPageHtml = `<!DOCTYPE html><html><head><meta charset="utf-8" />
<link href="https://fonts.googleapis.com/css2?family=Roboto:wght@400;500;700&display=swap" rel="stylesheet" />
<style>
body{font-family:Roboto,sans-serif;background:#1a1a1a;color:#eee;margin:0;padding:20px}
#se-widget-panel-modal{display:flex!important;position:fixed;inset:0;align-items:center;justify-content:center;background:rgba(0,0,0,.55);z-index:99}
#se-widget-panel-modal.hidden{display:flex!important}
${styles}
${panelCss}
</style></head><body>
${panelMarkup}
<script>
window.electronAPI = {
  seWidgetGetPanelState: async () => ({ ok: true, state: ${JSON.stringify(panelState)} }),
  getSeWidgetUrl: async () => '${base}/se-widget',
  seWidgetImportZip: async () => ({ ok: true, id: 'demo-import' }),
  seWidgetSetActive: async () => ({ ok: true }),
  seWidgetSaveFields: async () => ({ ok: true }),
  seWidgetSaveGoals: async () => ({ ok: true }),
  seWidgetResetSession: async () => ({ ok: true }),
  seWidgetSimulate: async () => ({ ok: true }),
  seWidgetReloadOverlay: async () => ({ ok: true }),
  onSeWidgetStateChanged: () => {},
};
</script>
<script>${panelJs}</script>
<script>
document.addEventListener('DOMContentLoaded', () => {
  const modal = document.getElementById('se-widget-panel-modal');
  if (modal) modal.classList.remove('hidden');
  const gate = document.getElementById('se-widget-import-gate');
  if (gate) gate.textContent = 'Pro active — you can import Etsy / StreamElements widget zips.';
  const root = document.getElementById('se-widget-fields-root');
  const state = ${JSON.stringify(panelState)};
  if (root && state.fieldsUi) {
    root.innerHTML = '';
    state.fieldsUi.list.forEach((field) => {
      const row = document.createElement('div');
      row.className = 'se-field-row';
      row.dataset.fieldKey = field.key;
      const label = document.createElement('label');
      label.textContent = field.label || field.key;
      row.appendChild(label);
      let input;
      if (field.type === 'checkbox') {
        input = document.createElement('input');
        input.type = 'checkbox';
        input.checked = !!state.fieldData[field.key];
      } else if (field.type === 'colorpicker') {
        input = document.createElement('input');
        input.type = 'color';
        input.value = String(state.fieldData[field.key] || '#ffffff').slice(0, 7);
      } else if (field.type === 'slider' || field.type === 'number') {
        input = document.createElement('input');
        input.type = field.type === 'slider' ? 'range' : 'number';
        input.value = state.fieldData[field.key] != null ? state.fieldData[field.key] : '';
      } else if (field.type === 'dropdown') {
        input = document.createElement('select');
        Object.entries(field.options || {}).forEach(([val, lab]) => {
          const opt = document.createElement('option');
          opt.value = val;
          opt.textContent = lab;
          if (val === state.fieldData[field.key]) opt.selected = true;
          input.appendChild(opt);
        });
      } else {
        input = document.createElement('input');
        input.type = 'text';
        input.value = state.fieldData[field.key] != null ? state.fieldData[field.key] : '';
      }
      row.appendChild(input);
      root.appendChild(row);
    });
  }
});
</script>
</body></html>`;

const panelHtmlPath = path.join(tmpUser, 'panel.html');
fs.writeFileSync(panelHtmlPath, panelPageHtml);

const browser = await chromium.launch();
const panelPage = await browser.newPage({ viewport: { width: 1400, height: 900 } });
await panelPage.goto(pathToFileURL(panelHtmlPath).href);
await panelPage.waitForTimeout(800);
await panelPage.screenshot({
  path: path.join(outDir, 'se_widget_import_settings_form.png'),
  fullPage: true,
});

const recordPage = await browser.newPage({
  viewport: { width: 1920, height: 1080 },
  recordVideo: { dir: outDir, size: { width: 1920, height: 1080 } },
});
await recordPage.goto(`${base}/se-widget`, { waitUntil: 'networkidle' });
await recordPage.evaluate(() => {
  document.body.style.background = '#0d0d14';
});
await recordPage.waitForTimeout(1200);

for (const kind of ['follower', 'subscriber', 'cheer', 'follower']) {
  service.simulateEvent(kind, overlayClients, overlayRegistry);
  await recordPage.waitForTimeout(900);
}

await recordPage.waitForTimeout(600);
const video = await recordPage.video();
await recordPage.close();
const rawVideo = await video.path();
const demoPath = path.join(outDir, 'se_widget_overlay_simulation.mp4');
fs.copyFileSync(rawVideo, demoPath);

await browser.close();
server.close();

console.log('Artifacts written to', outDir);
console.log('- se_widget_import_settings_form.png');
console.log('- se_widget_overlay_simulation.mp4');