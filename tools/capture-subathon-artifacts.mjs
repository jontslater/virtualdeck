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
const formatJs = fs.readFileSync(path.join(root, 'public/subathon-format.js'), 'utf8');

const panelStart = indexHtml.indexOf('id="subathon-panel-modal"');
const panelEnd = indexHtml.indexOf('<!-- Raid Favorites Modal -->');
const panelMarkup = indexHtml.slice(indexHtml.lastIndexOf('<div', panelStart), panelEnd);

function panelShell(bodyExtra = '') {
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
#subathon-panel-modal { display: flex !important; position: fixed; inset: 0; align-items: center; justify-content: center; background: rgba(0,0,0,0.55); z-index: 99; }
#subathon-panel-modal.hidden { display: flex !important; }
details summary { cursor: pointer; margin-bottom: 8px; }
details[open] summary { margin-bottom: 10px; }
</style>
<script>${formatJs}</script>
</head><body>${panelMarkup}${bodyExtra}</body></html>`;
}

function startOverlayServer() {
  const overlayDir = path.join(root, 'overlays/subathonOverlay');
  return new Promise((resolve) => {
    const httpServer = http.createServer((req, res) => {
      const url = (req.url || '/').split('?')[0];
      if (url === '/subathon' || url === '/') {
        res.setHeader('Content-Type', 'text/html');
        res.end(fs.readFileSync(path.join(overlayDir, 'index.html')));
      } else if (url === '/subathon-overlay.js') {
        res.setHeader('Content-Type', 'application/javascript');
        res.end(fs.readFileSync(path.join(overlayDir, 'subathon-overlay.js')));
      } else if (url === '/subathon-overlay.css') {
        res.setHeader('Content-Type', 'text/css');
        res.end(fs.readFileSync(path.join(overlayDir, 'subathon-overlay.css')));
      } else {
        res.writeHead(404);
        res.end();
      }
    });
    const wss = new WebSocketServer({ server: httpServer });
    wss.on('connection', (ws) => {
      ws.on('message', () => {});
    });
    httpServer.listen(0, '127.0.0.1', () => {
      resolve({ httpServer, base: `http://127.0.0.1:${httpServer.address().port}` });
    });
  });
}

function demoPayload(layout, extras = {}) {
  return {
    remainingMs: 2 * 60 * 60 * 1000 + 15 * 60 * 1000,
    formatted: '02:15:00',
    progress: 0.56,
    timerState: 'running',
    multiplier: 1,
    multiplierActive: false,
    config: {
      layoutStyle: layout,
      labelText: layout === 'neon' ? 'HOLIDAY SUBATHON' : 'SUBATHON',
      showLabel: true,
      textColor: layout === 'neon' ? '#FFFFFF' : '#ffffff',
      accentColor: layout === 'neon' ? '#FFCD28' : '#9146ff',
      borderColor: layout === 'neon' ? '#28AA50' : '#9146ff',
      backgroundColor: layout === 'neon' ? '#14183C' : '#0c1018',
      backgroundOpacity: 82,
      backgroundTransparent: layout === 'minimal',
      fontSizePx: 72,
      fontScale: 1,
      fontFamily: "'Segoe UI', system-ui, sans-serif",
      bumpColor: layout === 'neon' ? '#E62832' : '#9146ff',
      bumpAnimation: true,
      bumpAnimationStyle: 'float',
      timeFormat: 'hms',
      positionX: 50,
      positionY: 12,
      resolvedBackground:
        layout === 'minimal' ? 'transparent' : layout === 'neon' ? 'rgba(20, 24, 60, 0.88)' : 'rgba(12, 16, 24, 0.82)',
    },
    ...extras,
  };
}

async function main() {
  const browser = await chromium.launch();
  const panelPage = await browser.newPage({ viewport: { width: 1360, height: 920 } });
  await panelPage.setContent(
    panelShell(`
    <script>
      document.querySelectorAll('details').forEach(d => d.open = true);
      const iframe = document.getElementById('subathon-preview-frame');
      iframe.removeAttribute('src');
      iframe.srcdoc = \`<!DOCTYPE html><html><head><link rel="stylesheet" href="/subathon-overlay.css"></head>
      <body style="margin:0;background:#111"><div id="fake" style="color:#fff;padding:20px">Preview loads overlay styles when app is running.</div>
      <script src="/subathon-overlay.js"><\\/script></body></html>\`;
    </script>`),
  );
  await panelPage.waitForTimeout(300);
  await panelPage.screenshot({ path: path.join(outDir, 'subathon-settings-ui.png'), fullPage: true });

  const previewPage = await browser.newPage({ viewport: { width: 1360, height: 920 } });
  const srv = await startOverlayServer();
  const previewPanel = panelShell(`
  <script>
    document.querySelectorAll('details').forEach(d => d.open = true);
  </script>
  <script src="file://${path.join(root, 'public/subathon-format.js')}"></script>
  <script src="file://${path.join(root, 'public/subathon-panel.js').replace(/\\/g, '/')}"></script>`);
  // Simpler: embed iframe pointing at live overlay server with preview mode + postMessage
  await previewPage.setContent(panelShell());
  await previewPage.evaluate((base) => {
    document.querySelectorAll('details').forEach((d) => (d.open = true));
    const frame = document.getElementById('subathon-preview-frame');
    frame.src = base + '/subathon?preview=1';
    return new Promise((resolve) => {
      frame.onload = () => {
        const payload = {
          remainingMs: 7200000,
          formatted: '02:00:00',
          progress: 0.5,
          timerState: 'running',
          config: {
            layoutStyle: 'boxed',
            labelText: 'SUBATHON',
            showLabel: true,
            textColor: '#ffffff',
            accentColor: '#9146ff',
            borderColor: '#9146ff',
            backgroundColor: '#0c1018',
            backgroundOpacity: 82,
            fontSizePx: 72,
            resolvedBackground: 'rgba(12, 16, 24, 0.82)',
          },
        };
        frame.contentWindow.postMessage({ type: 'subathonPreview', payload }, '*');
        setTimeout(resolve, 400);
      };
    });
  }, srv.base);
  await previewPage.waitForTimeout(600);
  await previewPage.screenshot({ path: path.join(outDir, 'subathon-settings-preview.png'), fullPage: true });

  const layouts = ['boxed', 'minimal', 'neon', 'progress-ring'];
  for (const layout of layouts) {
    const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
    await page.goto(`${srv.base}/subathon?preview=1`);
    await page.evaluate(
      (payload) => window.__subathonDemoUpdate && window.__subathonDemoUpdate(payload),
      demoPayload(layout),
    );
    await page.waitForTimeout(200);
    await page.screenshot({ path: path.join(outDir, `subathon-overlay-${layout}.png`) });
    await page.close();
  }

  const videoPage = await browser.newPage({
    viewport: { width: 1920, height: 1080 },
    recordVideo: { dir: outDir, size: { width: 1920, height: 1080 } },
  });
  await videoPage.goto(`${srv.base}/subathon?preview=1`);
  await videoPage.waitForFunction(() => typeof window.__subathonDemoUpdate === 'function');
  const pushDemo = async (payload) => {
    await videoPage.evaluate((p) => window.__subathonDemoUpdate(p), payload);
  };
  await pushDemo(demoPayload('boxed'));
  await videoPage.waitForTimeout(1200);
  await pushDemo({ ...demoPayload('neon'), addedSeconds: 120, addedLabel: '+120s' });
  await videoPage.waitForTimeout(2500);
  await pushDemo(demoPayload('progress-ring'));
  await videoPage.waitForTimeout(2000);
  await videoPage.close();

  const videos = fs.readdirSync(outDir).filter((f) => f.endsWith('.webm'));
  const latest = videos.map((f) => ({ f, t: fs.statSync(path.join(outDir, f)).mtimeMs })).sort((a, b) => b.t - a.t)[0];
  if (latest) fs.renameSync(path.join(outDir, latest.f), path.join(outDir, 'subathon-overlay-looks-demo.webm'));

  srv.httpServer.close();
  await browser.close();

  const { execSync } = await import('child_process');
  try {
    execSync(
      `ffmpeg -y -i ${outDir}/subathon-overlay-looks-demo.webm -c:v libx264 -pix_fmt yuv420p -r 30 -t 8 -vf scale=1920:1080 ${outDir}/subathon-overlay-looks-demo.mp4`,
      { stdio: 'ignore' },
    );
  } catch (_) {
    /* optional */
  }
  console.log('Artifacts in', outDir);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});