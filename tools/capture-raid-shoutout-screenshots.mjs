#!/usr/bin/env node
/**
 * Static mock screenshots for Raid Shoutout PR (no Electron required).
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { chromium } from 'playwright';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const outDir = '/opt/cursor/artifacts';
fs.mkdirSync(outDir, { recursive: true });

const html = `<!DOCTYPE html><html><head><meta charset="utf-8"/>
<style>
  body{font-family:Segoe UI,system-ui,sans-serif;background:#1a1a22;color:#eee;padding:24px}
  h2{margin:0 0 12px;font-size:18px}
  .row{display:flex;gap:16px;flex-wrap:wrap}
  .card{width:140px;background:#2a2a35;border-radius:12px;padding:12px;border:1px solid #3d3d4a}
  .type{font-size:10px;color:#a78bfa;text-transform:uppercase}
  .name{font-weight:600;font-size:13px;margin:6px 0}
  .face{font-size:11px;color:#aaa;min-height:36px}
  .panel{max-width:520px;background:#24242e;border-radius:12px;padding:16px;border:1px solid #3d3d4a;margin-top:20px}
  label{display:block;margin:8px 0}
  textarea,input,select{width:100%;box-sizing:border-box;background:#1a1a22;color:#eee;border:1px solid #444;border-radius:6px;padding:8px}
</style></head><body>
<h2>Raid Shoutout — button faces</h2>
<div class="row">
  <div class="card"><div class="type">Raid SO</div><div class="name">Raid Thanks</div><div class="face">Waiting for raid…</div></div>
  <div class="card"><div class="type">Raid SO</div><div class="name">Raid Thanks</div><div class="face">NightOwl · 128 viewers</div></div>
  <div class="card" style="border-color:#7c3aed"><div class="type">Raid SO</div><div class="name">Raid Thanks</div><div class="face"><strong style="color:#c4b5fd">Preview</strong><br>YO chat — NightOwl just dropped 128 raiders! Go show love…</div></div>
</div>
<div class="panel">
<h2>Settings panel</h2>
<label>Chat message template<textarea rows="3">Thanks for the raid {raider} with {viewers} viewers! … twitch.tv/{raider}</textarea></label>
<label><input type="checkbox" checked /> Native shoutout</label>
<label><input type="checkbox" checked /> Chat message</label>
<label><input type="checkbox" /> Pro: AI-written shoutout</label>
<button style="margin-top:8px;padding:8px 12px">Test with fake raid</button>
</div>
</body></html>`;

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 720, height: 520 } });
await page.setContent(html);
await page.screenshot({ path: path.join(outDir, 'raid-shoutout-states.png'), fullPage: true });
await browser.close();
console.log('Saved', path.join(outDir, 'raid-shoutout-states.png'));