import fs from 'fs';
import path from 'path';
import http from 'http';
import { WebSocketServer } from 'ws';
import { fileURLToPath } from 'url';
import { chromium } from 'playwright';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(__dirname, '..');
const outDir = '/opt/cursor/artifacts';
fs.mkdirSync(outDir, { recursive: true });

const css = fs.readFileSync(path.join(root, 'public/styles.css'), 'utf8');
const panelCss = fs.readFileSync(path.join(root, 'public/subathon-panel.css'), 'utf8');
const indexHtml = fs.readFileSync(path.join(root, 'public/index.html'), 'utf8');

const panelStart = indexHtml.indexOf('id="subathon-panel-modal"');
const panelEnd = indexHtml.indexOf('<!-- Raid Favorites Modal -->');
const panelMarkup = indexHtml.slice(indexHtml.lastIndexOf('<div', panelStart), panelEnd);

const deckStart = indexHtml.indexOf('id="settings-modal"');
const deckEnd = indexHtml.indexOf('id="alert-widget-modal"');
let deckMarkup = indexHtml.slice(indexHtml.lastIndexOf('<div', deckStart), deckEnd);
deckMarkup = deckMarkup.replace('class="hidden"', 'class=""');

function shell(extraCss, body, script = '') {
  return `<!DOCTYPE html><html><head><meta charset="utf-8"/>
<style>
:root {
  --bg-primary: #0f1117;
  --bg-secondary: #1a1f2e;
  --text-primary: #f4f4f5;
  --text-secondary: #a1a1aa;
  --text-tertiary: #71717a;
  --accent-primary: #9146ff;
  --border-color: #333;
}
body { margin: 0; background: var(--bg-primary); font-family: Segoe UI, sans-serif; }
${css}
${panelCss}
${extraCss}
</style></head><body>${body}${script}</body></html>`;
}

function startOverlayDemoServer() {
  const overlayDir = path.join(root, 'overlays/subathonOverlay');
  return new Promise((resolve) => {
    const httpServer = http.createServer((req, res) => {
      const url = (req.url || '/').split('?')[0];
      if (url === '/subathon' || url === '/') {
        let html = fs.readFileSync(path.join(overlayDir, 'index.html'), 'utf8');
        html = html.replace('/subathon-overlay.js', '/subathon-overlay.js');
        res.setHeader('Content-Type', 'text/html');
        res.end(html);
      } else if (url === '/subathon-overlay.js') {
        res.setHeader('Content-Type', 'application/javascript');
        res.end(fs.readFileSync(path.join(overlayDir, 'subathon-overlay.js')));
      } else {
        res.writeHead(404);
        res.end();
      }
    });

    const wss = new WebSocketServer({ server: httpServer });
    let remainingMs = 3 * 60 * 1000 + 45 * 1000;

    function payload(extras = {}) {
      const sec = Math.max(0, Math.ceil(remainingMs / 1000));
      const m = Math.floor(sec / 60);
      const s = sec % 60;
      const formatted = `${m}:${String(s).padStart(2, '0')}`;
      return {
        type: 'subathonUpdate',
        data: {
          remainingMs,
          formatted,
          timerState: 'running',
          multiplier: 1,
          multiplierActive: false,
          config: {
            labelText: 'SUBATHON',
            showLabel: true,
            textColor: '#ffffff',
            accentColor: '#9146ff',
            backgroundColor: 'rgba(12, 16, 24, 0.88)',
            positionX: 50,
            positionY: 12,
            fontScale: 1,
          },
          ...extras,
        },
      };
    }

    wss.on('connection', (ws) => {
      ws.send(JSON.stringify(payload()));
      const tick = setInterval(() => {
        remainingMs = Math.max(0, remainingMs - 1000);
        ws.send(JSON.stringify(payload()));
        if (remainingMs <= 0) clearInterval(tick);
      }, 1000);
      setTimeout(() => {
        remainingMs += 120 * 1000;
        ws.send(JSON.stringify(payload({ addedSeconds: 120, addedLabel: '+120s', action: 'add' })));
      }, 3200);
    });

    httpServer.listen(0, '127.0.0.1', () => {
      const port = httpServer.address().port;
      resolve({ httpServer, port, base: `http://127.0.0.1:${port}` });
    });
  });
}

async function main() {
  const browser = await chromium.launch();

  const panelPage = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  await panelPage.setContent(
    shell(
      `#subathon-panel-modal { display: flex !important; position: fixed; inset: 0; align-items: center; justify-content: center; background: rgba(0,0,0,0.55); }
       #subathon-panel-modal.hidden { display: flex !important; }
       details summary { cursor: pointer; margin-bottom: 8px; }`,
      panelMarkup,
    ),
  );
  await panelPage.screenshot({ path: path.join(outDir, 'subathon-settings-ui.png'), fullPage: true });

  const deckPage = await browser.newPage({ viewport: { width: 1100, height: 720 } });
  const deckBody = `${deckMarkup}
    <script>
      const audioSec = document.getElementById('audio-file-section');
      if (audioSec) audioSec.style.display = 'none';
      const appSec = document.getElementById('app-file-section');
      if (appSec) appSec.style.display = 'none';
      const subSec = document.getElementById('subathon-control-section');
      if (subSec) { subSec.classList.remove('hidden'); subSec.style.display = 'block'; }
      document.getElementById('settings-modal-title').textContent = 'Add Subathon Control Button';
      document.getElementById('subathon-action-select').value = 'add-time';
      document.getElementById('subathon-adjust-seconds').value = '120';
      document.getElementById('label-input').value = '+2 min Subathon';
    </script>`;
  await deckPage.setContent(shell('', deckBody));
  await deckPage.waitForSelector('#subathon-action-select', { state: 'visible' });
  await deckPage.screenshot({ path: path.join(outDir, 'subathon-deck-controls.png'), fullPage: true });

  const demo = await startOverlayDemoServer();
  const videoPage = await browser.newPage({
    viewport: { width: 1920, height: 1080 },
    recordVideo: { dir: outDir, size: { width: 1920, height: 1080 } },
  });
  await videoPage.goto(`${demo.base}/subathon`);
  await videoPage.waitForTimeout(8500);
  const overlayShot = await videoPage.screenshot({ type: 'png' });
  fs.writeFileSync(path.join(outDir, 'subathon-overlay-frame.png'), overlayShot);
  await videoPage.close();

  const videos = fs.readdirSync(outDir).filter((f) => f.endsWith('.webm'));
  const latest = videos
    .map((f) => ({ f, t: fs.statSync(path.join(outDir, f)).mtimeMs }))
    .sort((a, b) => b.t - a.t)[0];
  if (latest) {
    fs.renameSync(path.join(outDir, latest.f), path.join(outDir, 'subathon-overlay-demo.webm'));
  }

  demo.httpServer.close();
  await browser.close();
  console.log('Artifacts written to', outDir);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});