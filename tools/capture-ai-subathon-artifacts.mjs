import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { chromium } from 'playwright';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(__dirname, '..');
const outDir = '/opt/cursor/artifacts';
fs.mkdirSync(outDir, { recursive: true });

const css = fs.readFileSync(path.join(root, 'public/styles.css'), 'utf8');
const subCss = fs.readFileSync(path.join(root, 'public/subathon-panel.css'), 'utf8');
const indexHtml = fs.readFileSync(path.join(root, 'public/index.html'), 'utf8');

const llmStart = indexHtml.indexOf('id="shared-ai-llm-preferences-section"');
const llmEnd = indexHtml.indexOf('id="raven-api-preferences-section"');
const llmSection = indexHtml.slice(indexHtml.lastIndexOf('<div', llmStart), llmEnd);

const subStart = indexHtml.indexOf('id="subathon-panel-modal"');
const subEnd = indexHtml.indexOf('id="ai-feature-confirm-modal"');
let subModal = indexHtml.slice(indexHtml.lastIndexOf('<div', subStart), subEnd);

const confirmStart = indexHtml.indexOf('id="ai-feature-confirm-modal"');
const confirmEnd = indexHtml.indexOf('<!-- Raid Favorites Modal -->');
const confirmModal = indexHtml.slice(indexHtml.lastIndexOf('<div', confirmStart), confirmEnd);

function shell(body, extra = '') {
  return `<!DOCTYPE html><html><head><meta charset="utf-8"/>
<style>
:root {
  --bg-primary: #1a1d24;
  --bg-secondary: #252a33;
  --bg-tertiary: #2d333d;
  --text-primary: #f2f2f2;
  --text-secondary: #b8bcc4;
  --text-tertiary: #8a8f98;
  --accent-primary: #9146ff;
  --border-primary: #3a3f4b;
}
body { margin: 0; background: var(--bg-primary); color: var(--text-primary); font-family: Segoe UI, system-ui, sans-serif; padding: 24px; }
${css}
${subCss}
.preferences-section { max-width: 520px; margin: 0 auto; background: var(--bg-tertiary); padding: 20px; border-radius: 12px; }
#subathon-panel-modal, #ai-feature-confirm-modal { display: flex !important; position: fixed; inset: 0; align-items: center; justify-content: center; background: rgba(0,0,0,0.65); }
.hidden { display: none !important; }
${extra}
</style></head><body>${body}</body></html>`;
}

function fillConfirmFields() {
  return `
<div id="ai-feature-confirm-modal" class="alert-widget" role="dialog">
  <div class="alert-widget-backdrop"></div>
  <div class="alert-widget-content" style="max-width:640px;background:var(--bg-tertiary);border-radius:12px;padding:16px">
    <h3>Subathon rewards — confirm before applying</h3>
    <p style="font-size:12px;color:var(--text-secondary)">Applied 5 min per T1 sub from image</p>
    <div class="ai-feature-confirm-fields">
      <h4 class="ai-confirm-group-title">New subs</h4>
      <label class="ai-confirm-field-row"><span>New sub T1 (sec)</span><input class="preference-input" value="300" /></label>
      <h4 class="ai-confirm-group-title">Bits</h4>
      <label class="ai-confirm-field-row"><span>Seconds per chunk</span><input class="preference-input" value="120" /></label>
      <label class="ai-confirm-field-row"><span>Bits chunk size</span><input class="preference-input" value="100" /></label>
    </div>
    <button class="preference-button primary">Apply to form</button>
  </div>
</div>`;
}

async function main() {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });

  await page.setContent(
    shell(llmSection.replace('Loading AI provider settings…', 'OpenAI (ChatGPT) · gpt-4o · API key saved')),
  );
  await page.locator('#ai-llm-provider-select').evaluate((el) => {
    el.innerHTML = '<option selected>OpenAI (ChatGPT)</option><option>Anthropic (Claude)</option><option>xAI (Grok)</option>';
  });
  await page.screenshot({ path: path.join(outDir, 'ai-provider-settings.png') });

  subModal = subModal.replace('class="alert-widget hidden"', 'class="alert-widget"');
  subModal = subModal.replace(
    'Drop an image here or click to upload',
    '✓ Rules image received — extracting…',
  );
  const appliedSub = subModal.replace('id="subathon-sub-t1"', 'id="subathon-sub-t1" value="300"');
  const appliedBits = appliedSub.replace('id="subathon-bits-seconds" min="0" value="30"', 'id="subathon-bits-seconds" min="0" value="120"');

  await page.setContent(shell(appliedBits + fillConfirmFields(), '#ai-feature-confirm-modal { display:none }'));
  await page.screenshot({ path: path.join(outDir, 'subathon-ai-extract-flow.png') });

  await page.setContent(
    shell(
      appliedBits.replace('class="alert-widget"', 'class="alert-widget hidden"') + fillConfirmFields(),
      '#ai-feature-confirm-modal { display:flex!important }',
    ),
  );
  await page.screenshot({ path: path.join(outDir, 'subathon-ai-confirm-preview.png') });

  await page.setContent(shell(appliedBits, '#subathon-sub-t1{outline:2px solid #9146ff}'));
  await page.screenshot({ path: path.join(outDir, 'subathon-ai-applied-fields.png') });

  const framesDir = path.join(outDir, 'ai-flow-frames');
  fs.mkdirSync(framesDir, { recursive: true });
  const steps = [
    shell(llmSection),
    shell(appliedBits + fillConfirmFields(), '#ai-feature-confirm-modal{display:none}'),
    shell(appliedBits.replace('class="alert-widget"', 'class="alert-widget hidden"') + fillConfirmFields()),
    shell(appliedBits),
  ];
  let i = 0;
  for (const html of steps) {
    await page.setContent(html);
    await page.screenshot({ path: path.join(framesDir, `frame-${String(i++).padStart(3, '0')}.png`) });
  }

  await browser.close();

  const { spawnSync } = await import('child_process');
  const ff = spawnSync(
    'ffmpeg',
    [
      '-y',
      '-framerate',
      '0.5',
      '-i',
      path.join(framesDir, 'frame-%03d.png'),
      '-vf',
      'scale=1920:1080:force_original_aspect_ratio=decrease,pad=1920:1080:(ow-iw)/2:(oh-ih)/2',
      '-c:v',
      'libx264',
      '-pix_fmt',
      'yuv420p',
      path.join(outDir, 'subathon-ai-setup-flow.mp4'),
    ],
    { encoding: 'utf8' },
  );
  if (ff.status !== 0) {
    console.warn('ffmpeg failed', ff.stderr);
  } else {
    console.log('Wrote video', path.join(outDir, 'subathon-ai-setup-flow.mp4'));
  }

  console.log('Artifacts in', outDir);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});