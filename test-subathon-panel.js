#!/usr/bin/env node
const assert = require('assert');
const fs = require('fs');
const path = require('path');

const root = __dirname;
const html = fs.readFileSync(path.join(root, 'public/index.html'), 'utf8');
const pre = fs.readFileSync(path.join(root, 'preload.js'), 'utf8');
const main = fs.readFileSync(path.join(root, 'main.js'), 'utf8');
const panelJs = fs.readFileSync(path.join(root, 'public/subathon-panel.js'), 'utf8');

assert.match(html, /id="subathon-panel-modal"/);
assert.match(html, /menu-tools-subathon/);
assert.match(html, /data-type="subathon-control"/);
assert.match(html, /id="subathon-control-section"/);
assert.match(html, /subathon-sub-prime/);
assert.match(html, /subathon-gift-t1/);
assert.match(html, /subathon-layout-style/);
assert.match(html, /subathon-skin-preset/);
assert.match(html, /subathon-bits-min/);
assert.match(html, /subathon-ai-dropzone/);
assert.match(html, /ai-feature-confirm-modal/);
assert.match(pre, /aiExtractSubathonRules/);
assert.match(pre, /subathonApplyAiPreview/);
assert.match(main, /ai-extract-subathon-rules/);
assert.match(panelJs, /applyRewardPatch/);
assert.match(html, /subathon-need-help-link/);
assert.match(html, /ai-llm-need-help-link/);
assert.match(html, /ai-feature-confirm-footer/);
assert.match(html, /ai-llm-model-custom/);
assert.match(pre, /openExternalUrl/);
assert.match(html, /subathon-ai-free-upsell/);
assert.match(html, /subathon-ai-upgrade-btn/);
assert.match(html, /subathon-ai-api-key-help-link/);
assert.match(html, /Set up from image or voice \(AI\).*pro-badge/s);
assert.match(fs.readFileSync(path.join(root, 'public/subathon-ai-setup.js'), 'utf8'), /promptProRequired/);
assert.match(fs.readFileSync(path.join(root, 'overlays/subathonOverlay/subathon-overlay.js'), 'utf8'), /fitStage/);
assert.match(main, /PRO_REQUIRED/);
assert.match(main, /canUseAiAssistant\(\)\.allowed/);
assert.match(html, /subathon-format\.js/);
assert.match(main, /subathon-overlay\.css/);

assert.match(pre, /get-subathon-config/);
assert.match(pre, /subathon-control/);
assert.match(pre, /onSubathonStateChanged/);

assert.match(main, /createSubathonService/);
assert.match(main, /url\.pathname === '\/subathon'/);
assert.match(main, /applySubathonToEventSub/);
assert.match(main, /runSubathonControl/);

assert.match(panelJs, /subathonControl/);
assert.match(panelJs, /getSubathonUrl/);
assert.match(panelJs, /pushPreviewToFrame/);
assert.match(panelJs, /scheduleLiveOverlaySave/);

const allow = fs.readFileSync(path.join(root, 'lib/jarvis-macro-allowlist.js'), 'utf8');
assert.match(allow, /subathon_control/);

console.log('✅ test-subathon-panel.js passed');