import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { chromium } from 'playwright';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(__dirname, '..');
const outDir = '/opt/cursor/artifacts';
const css = fs.readFileSync(path.join(root, 'public/styles.css'), 'utf8');
const popoutCss = fs.readFileSync(path.join(root, 'public/popouts/popout.css'), 'utf8');

fs.mkdirSync(outDir, { recursive: true });

function shell(inner, title) {
  return `<!DOCTYPE html>
<html data-theme="dark"><head><meta charset="utf-8"/><style>
:root { --bg-primary:#1a1a2e; --bg-secondary:#16213e; --bg-tertiary:#0f3460; --text-primary:#eaeaea; --text-secondary:#a8b2c1; --accent-primary:#e94560; --border-primary:rgba(255,255,255,0.12); }
body{margin:0;background:#12121c;font-family:Segoe UI,sans-serif;padding:16px}
${css}
${popoutCss}
h2{font-size:14px;color:#eaeaea;margin:0 0 12px}
</style></head><body><h2>${title}</h2>${inner}</body></html>`;
}

const managerHtml = (() => {
  const html = fs.readFileSync(path.join(root, 'public/index.html'), 'utf8');
  const start = html.indexOf('id="popouts-manager-section"');
  const end = html.indexOf('<!-- Updates Section -->');
  return html.slice(html.lastIndexOf('<div', start), end);
})();

const popoutSamples = [
  {
    name: 'popout-chat',
    body: `<div class="popout-root" style="width:340px;height:360px"><div class="popout-titlebar"><span>Twitch Chat</span></div><div class="popout-body"><div class="chat-line"><span class="chat-ts">2:30 PM</span><span class="chat-user">viewer1</span>: Hello stream!</div><div class="chat-line"><span class="chat-user">mod_user</span>: Welcome in</div></div></div>`,
  },
  {
    name: 'popout-stats',
    body: `<div class="popout-root" style="width:300px;height:220px"><div class="popout-titlebar"><span>Stream Stats</span></div><div class="popout-body"><div class="stat-row"><span>Viewers</span><strong>128</strong></div><div class="stat-row"><span>Followers (stream)</span><strong>4</strong></div><div class="stat-row"><span>Uptime</span><strong>1h 12m</strong></div></div></div>`,
  },
  {
    name: 'popout-events',
    body: `<div class="popout-root" style="width:320px;height:280px"><div class="popout-titlebar"><span>Live Events</span></div><div class="popout-body"><div class="event-item">newFan followed</div><div class="event-item">subscriber subscribed</div><div class="event-item">raider raided with 42 viewers</div></div></div>`,
  },
  {
    name: 'popout-raven',
    body: `<div class="popout-root" style="width:320px;height:240px"><div class="popout-titlebar"><span>Raven Replies</span></div><div class="popout-body"><div class="raven-line"><div style="font-size:10px;color:#888">2:31 PM · raven</div><div>Thanks for the follow! I'll keep an eye on chat.</div></div></div></div>`,
  },
  {
    name: 'popout-reminders',
    body: `<div class="popout-root" style="width:300px;height:180px"><div class="popout-titlebar"><span>Reminders</span></div><div class="popout-body"><div class="reminder-banner">Remember to talk!</div></div></div>`,
  },
  {
    name: 'popout-buttons',
    body: `<div class="popout-root" style="width:340px;height:300px"><div class="popout-titlebar"><span>Buttons</span></div><div class="popout-body"><div class="popout-grid" style="grid-template-columns:repeat(3,1fr)"><button class="popout-btn">BRB</button><button class="popout-btn">Hype</button><button class="popout-btn">Clip</button><button class="popout-btn">Raid</button><button class="popout-btn">Sound 1</button><button class="popout-btn">Sound 2</button></div></div></div>`,
  },
];

const trayMenu = shell(
  `<div style="width:220px;background:#1e1e2e;border:1px solid #444;border-radius:8px;padding:6px 0">
  <div style="padding:8px 14px">Open VirtualDeck</div><div style="height:1px;background:#444;margin:4px 0"></div>
  <div style="padding:8px 14px">Open Twitch Chat</div><div style="padding:8px 14px">Open Stream Stats</div>
  <div style="height:1px;background:#444;margin:4px 0"></div><div style="padding:8px 14px">Quit</div></div>`,
  'Tray menu (mock)',
);

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 900, height: 700 } });

await page.setContent(shell(managerHtml, 'Pop-out manager'), { waitUntil: 'load' });
await page.screenshot({ path: path.join(outDir, 'popout-manager.png'), fullPage: true });

await page.setContent(trayMenu, { waitUntil: 'load' });
await page.screenshot({ path: path.join(outDir, 'tray-menu.png') });

for (const p of popoutSamples) {
  await page.setContent(shell(p.body, p.name), { waitUntil: 'load' });
  await page.screenshot({ path: path.join(outDir, `${p.name}.png`) });
}

await browser.close();
console.log('Wrote pop-out screenshots to', outDir);