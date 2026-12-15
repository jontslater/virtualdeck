#!/usr/bin/env node
const assert = require('assert');
const fs = require('fs');
const path = require('path');

const html = fs.readFileSync(path.join(__dirname, 'public/index.html'), 'utf8');
const panelJs = fs.readFileSync(path.join(__dirname, 'public/se-widget-panel.js'), 'utf8');
const preload = fs.readFileSync(path.join(__dirname, 'preload.js'), 'utf8');
const main = fs.readFileSync(path.join(__dirname, 'main.js'), 'utf8');

assert.ok(html.includes('id="se-widget-panel-modal"'));
assert.ok(html.includes('id="se-widget-fields-root"'));
assert.ok(html.includes('id="menu-tools-se-widget"'));
assert.ok(html.includes('id="se-widget-help-link"'));
assert.ok(html.includes('Need help?'));
assert.ok(html.includes('se-widget-panel.js'));

assert.ok(panelJs.includes('seWidgetImportZip'));
assert.ok(panelJs.includes('data-se-sim'));
assert.ok(panelJs.includes('scheduleLiveFieldSave'));
assert.ok(panelJs.includes('se-font-select') || panelJs.includes('googleFont'));
assert.ok(panelJs.includes('seWidgetDuplicate'));
assert.ok(html.includes('se-widget-duplicate-btn'));
assert.ok(html.includes('se-widget-copy-url-btn'));
assert.ok(html.includes('se-widget-url-list'));

assert.ok(preload.includes('seWidgetGetPanelState'));
assert.ok(preload.includes('get-se-widget-url'));
assert.ok(preload.includes('seWidgetDuplicate'));
assert.ok(preload.includes('se-widget-open-help'));
assert.ok(preload.includes('seWidgetOpenHelp'));

assert.ok(main.includes('/se-widget'));
assert.ok(main.includes('se-widget-import-zip'));
assert.ok(main.includes('se-widget-duplicate'));
assert.ok(main.includes('se-widget-open-help'));

const constants = fs.readFileSync(path.join(__dirname, 'lib/se-widget/constants.js'), 'utf8');
assert.ok(constants.includes('https://virtualdeck.app/help/custom-goal-widget'));
assert.ok(panelJs.includes('seWidgetOpenHelp'));
assert.ok(main.includes('forwardTwitchToSeWidget'));

const escape = fs.readFileSync(path.join(__dirname, 'public/modal-escape.js'), 'utf8');
assert.ok(escape.includes('se-widget-panel-modal'));

console.log('✅ test-se-widget-panel.js passed');