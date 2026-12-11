/**
 * Static UI proofs for talking points (settings + dashboard + pop-out feed).
 * Usage: node tools/capture-talking-points-screenshots.mjs
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { chromium } from 'playwright';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const outDir = '/opt/cursor/artifacts';
fs.mkdirSync(outDir, { recursive: true });

const settingsHtml = `<!DOCTYPE html><html><head><meta charset="utf-8"/>
<style>
body{font-family:system-ui;background:#16213e;color:#eee;padding:24px;max-width:520px}
.panel{border:1px solid #334;padding:16px;border-radius:8px;background:#1a1a2e}
label{display:block;margin:12px 0 4px;font-size:13px}
select,input[type=text],input[type=number]{width:100%;padding:8px;border-radius:6px;border:1px solid #445;background:#0f0f23;color:#eee}
.checks label{display:inline-flex;margin-right:12px;font-size:12px}
h2{margin:0 0 12px;font-size:18px}
</style></head><body>
<div class="panel"><h2>Reminders — Customize</h2>
<label>Reminder mode</label>
<select><option>Remind me to talk (free)</option><option selected>Give me something to talk about (Pro)</option></select>
<label><input type="checkbox" checked/> Game facts (uses current Twitch category when live)</label>
<div class="checks"><label><input type="checkbox" checked/> Gaming history</label><label><input type="checkbox" checked/> Science</label><label><input type="checkbox" checked/> Space</label></div>
<label>Custom topic</label><input type="text" placeholder="Optional" value="indie roguelikes"/>
<label>Fact length</label><select><option selected>Short</option><option>Medium</option></select>
<label><input type="checkbox" checked/> Family-friendly filter</label>
<label><input type="checkbox" checked/> No repeats this session</label>
</div></body></html>`;

const factFeedHtml = `<!DOCTYPE html><html><head><meta charset="utf-8"/>
<link rel="stylesheet" href="file://${path.join(__dirname, '..', 'public', 'popouts', 'popout.css')}"/>
<style>body{background:#1a1a2e;padding:16px;font-family:Roboto,sans-serif;color:#eee;width:360px}
.popout-feed-line--reminder{padding:10px;border-radius:6px;background:rgba(233,69,96,.12);margin:8px 0;font-size:13px}
</style></head><body>
<div class="popout-feed-line popout-feed-line--reminder">
<span class="popout-feed-reminder-badge">Streamer only</span>
<strong class="streamer-reminder-dyk">Did you know…?</strong>
<span class="streamer-reminder-body">Hades won dozens of Game of the Year awards — its rogue-like structure is built on Greek myth vignettes you unlock as you escape the underworld.</span>
<button type="button" class="streamer-reminder-skip">Next fact</button>
</div></body></html>`;

const dashboardHtml = `<!DOCTYPE html><html><head><meta charset="utf-8"/>
<style>
body{font-family:system-ui;background:#0f0f23;color:#eee;padding:20px;width:320px}
.chat{border:1px solid #334;border-radius:8px;overflow:hidden}
.hdr{padding:8px 12px;background:#16213e;font-weight:600}
.banner{margin:8px;padding:10px;font-size:12px;line-height:1.45;border-radius:6px;border:1px solid #e9456055;background:#e9456014}
.skip{margin-left:8px;font-size:11px;padding:2px 8px;border-radius:4px;border:1px solid #555;background:#222;color:#eee}
.badge{font-size:9px;font-weight:700;text-transform:uppercase;padding:1px 5px;border-radius:3px;background:#333;color:#e94560;margin-right:6px}
.msgs{padding:8px;color:#aaa;font-size:12px}
</style></head><body>
<div class="chat"><div class="hdr">Twitch Chat</div>
<div class="banner"><span class="badge">Streamer only</span><strong style="color:#e94560">Did you know…?</strong>
 Hades won dozens of Game of the Year awards — great prompt for chat about favorite boons.<button class="skip">Next fact</button></div>
<div class="msgs">[chat messages…]</div></div></body></html>`;

async function shot(name, html, width, height) {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width, height } });
  await page.setContent(html, { waitUntil: 'load' });
  await page.screenshot({ path: path.join(outDir, name), fullPage: true });
  await browser.close();
}

await shot('talking-points-settings-panel.png', settingsHtml, 560, 520);
await shot('talking-points-popout-feed.png', factFeedHtml, 400, 180);
await shot('talking-points-dashboard-banner.png', dashboardHtml, 360, 220);
console.log('Saved talking points screenshots to', outDir);