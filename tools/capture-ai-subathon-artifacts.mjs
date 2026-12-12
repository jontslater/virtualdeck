import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { chromium } from 'playwright';
import { PROVIDER_ORDER, AI_LLM_PROVIDERS } from '../lib/ai-llm-providers.js';
import { buildSubathonConfirmPreview, parseSubathonExtractJson } from '../lib/subathon-ai-extract.js';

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
const confirmModalHtml = indexHtml.slice(indexHtml.lastIndexOf('<div', confirmStart), confirmEnd);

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
  --border-color: rgba(255,255,255,0.12);
}
body { margin: 0; background: var(--bg-primary); color: var(--text-primary); font-family: Segoe UI, system-ui, sans-serif; padding: 24px; }
${css}
${subCss}
.preferences-section { max-width: 520px; margin: 0 auto; background: var(--bg-tertiary); padding: 20px; border-radius: 12px; }
#subathon-panel-modal, #ai-feature-confirm-modal { display: flex !important; position: fixed; inset: 0; align-items: center; justify-content: center; background: rgba(0,0,0,0.65); z-index: 200; }
.hidden { display: none !important; }
${extra}
</style></head><body>${body}</body></html>`;
}

function buildModelOptionsHtml(providerId, selectedModel) {
  const p = AI_LLM_PROVIDERS[providerId] || AI_LLM_PROVIDERS.openai;
  const models = p.models || [p.defaultModel];
  return models
    .map((m) => `<option value="${m}"${m === selectedModel ? ' selected' : ''}>${m}</option>`)
    .join('')
    + '<option value="__custom__">Custom model…</option>';
}

function buildProviderOptionsHtml(selected) {
  return PROVIDER_ORDER.map((id) => {
    const p = AI_LLM_PROVIDERS[id];
    return `<option value="${id}"${id === selected ? ' selected' : ''}>${p.label}</option>`;
  }).join('');
}

function renderConfirmFieldsHtml(fields) {
  let html = '';
  let group = '';
  for (const f of fields) {
    if (f.group && f.group !== group) {
      group = f.group;
      html += `<h4 class="ai-confirm-group-title">${group}</h4>`;
    }
    const val = f.type === 'boolean' ? (f.value ? 'checked' : '') : f.value;
    if (f.type === 'boolean') {
      html += `<label class="ai-confirm-field-row"><span>${f.label}</span><input type="checkbox" ${val} /></label>`;
    } else {
      html += `<label class="ai-confirm-field-row"><span>${f.label}</span><input class="preference-input" type="${f.type === 'number' ? 'number' : 'text'}" value="${val}" /></label>`;
    }
  }
  return html;
}

async function main() {
  const parsed = parseSubathonExtractJson({
    startDurationHours: 6,
    newSubSeconds: { t1: 300, t2: 240, t3: 600, prime: 120 },
    bits: { perAmount: 100, seconds: 120, minimumBits: 50 },
    eventsEnabled: { sub: true, bits: true, follow: true },
    notes: ['Applied 5 min per T1 sub from image'],
  });
  const preview = buildSubathonConfirmPreview(parsed, {});

  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });

  let llmPage = llmSection
    .replace('Loading AI provider settings…', 'OpenAI (ChatGPT) · gpt-4o · API key saved')
    .replace('<select id="ai-llm-provider-select" class="preference-input"></select>', `<select id="ai-llm-provider-select" class="preference-input">${buildProviderOptionsHtml('openai')}</select>`)
    .replace(
      '<select id="ai-llm-model-select" class="preference-input"></select>',
      `<select id="ai-llm-model-select" class="preference-input">${buildModelOptionsHtml('openai', 'gpt-4o')}</select>`,
    );
  await page.setContent(shell(llmPage));
  await page.screenshot({ path: path.join(outDir, 'ai-provider-settings.png') });

  subModal = subModal.replace('class="alert-widget hidden"', 'class="alert-widget"');

  const freeUserModal = subModal
    .replace('subathon-ai-upsell hidden', 'subathon-ai-upsell')
    .replace('<div id="subathon-ai-pro-tools">', '<div id="subathon-ai-pro-tools" class="hidden">');
  await page.setContent(shell(freeUserModal, '#ai-feature-confirm-modal{display:none!important}'));
  await page.locator('#subathon-ai-free-upsell').scrollIntoViewIfNeeded();
  await page.locator('#subathon-ai-free-upsell').screenshot({
    path: path.join(outDir, 'subathon-ai-free-user-upsell.png'),
  });
  await page.screenshot({ path: path.join(outDir, 'subathon-ai-free-user-panel.png') });

  const appliedBits = subModal
    .replace('id="subathon-sub-t1"', 'id="subathon-sub-t1" value="300"')
    .replace('id="subathon-bits-seconds" min="0" value="30"', 'id="subathon-bits-seconds" min="0" value="120"');

  let confirmShown = confirmModalHtml.replace('class="alert-widget hidden"', 'class="alert-widget"');
  confirmShown = confirmShown.replace(
    '<div id="ai-feature-confirm-fields" class="ai-feature-confirm-fields"></div>',
    `<div id="ai-feature-confirm-fields" class="ai-feature-confirm-fields">${renderConfirmFieldsHtml(preview.fields)}</div>`,
  );
  confirmShown = confirmShown.replace('Confirm settings', preview.title);

  await page.setContent(
    shell(
      appliedBits.replace('class="alert-widget"', 'class="alert-widget hidden"') + confirmShown,
      '#subathon-panel-modal{display:none!important}',
    ),
  );
  const confirmBody = page.locator('.ai-feature-confirm-body');
  await confirmBody.evaluate((el) => {
    el.scrollTop = el.scrollHeight;
  });
  await page.screenshot({ path: path.join(outDir, 'subathon-ai-confirm-preview.png') });

  await page.setContent(shell(appliedBits, '#ai-feature-confirm-modal{display:none!important}'));
  await page.screenshot({ path: path.join(outDir, 'subathon-ai-applied-fields.png') });

  const framesDir = path.join(outDir, 'ai-flow-frames');
  fs.mkdirSync(framesDir, { recursive: true });
  const steps = [
    shell(llmPage),
    shell(appliedBits.replace('class="alert-widget"', 'class="alert-widget hidden"') + confirmShown),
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
      '0.33',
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
  if (ff.status !== 0) console.warn('ffmpeg failed', ff.stderr);
  console.log('Artifacts in', outDir);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});