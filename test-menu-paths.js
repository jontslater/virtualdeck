#!/usr/bin/env node
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const policy = require('./lib/packaged-ui-policy');

const script = fs.readFileSync(path.join(__dirname, 'public/script.js'), 'utf8');
const html = fs.readFileSync(path.join(__dirname, 'public/index.html'), 'utf8');
const host = fs.readFileSync(path.join(__dirname, 'raven-host.js'), 'utf8');

assert.ok(!script.includes('Tools → Alert Widget'), 'old Tools → Alert Widget paths should be gone');
assert.ok(script.includes('Alerts → Alerts…') || script.includes('Alerts →'), 'use Alerts menu paths');
assert.ok(!script.includes('Tools → Raven AI →'), 'Raven paths must use Raven → …');
assert.ok(script.includes('Raven → Restart Raven') || script.includes('Raven → Start Raven'));

assert.ok(html.includes('menu-tools-raven-restart'), 'title bar Restart Raven item');
assert.ok(html.includes('id="menu-stream"'), 'Stream top-level menu');
assert.ok(html.includes('id="menu-raven"'), 'Raven top-level menu');
assert.ok(html.includes('id="menu-look"'), 'Look top-level menu');
assert.ok(html.includes('id="menu-settings"'), 'Settings top-level menu');
assert.ok(html.includes('id="menu-alerts"'), 'Alerts top-level menu');
assert.ok(html.includes('id="menu-chat"'), 'Chat top-level menu');
assert.ok(html.includes('id="menu-deck"'), 'Deck top-level menu');
assert.ok(html.includes('menu-stream-talk-reminders-toggle'), 'Talk Reminders on/off in Stream menu');
assert.ok(html.includes('menu-stream-promises-recap-toggle'), 'Promises recap on/off in Stream menu');
assert.ok(html.includes('menu-tools-twitch-activity'), 'Twitch Setup surfaced in title-bar Settings');
assert.ok(html.includes('menu-dropdown--anchored'), 'anchored scrollable menus');
assert.ok(host.includes("label: 'Restart Raven AI'") || host.includes("label: 'Restart Raven'"), 'native Restart Raven menu item');

const pre = fs.readFileSync(path.join(__dirname, 'preload.js'), 'utf8');
assert.ok(pre.includes('raven-restart'), 'preload raven restart IPC');
assert.ok(pre.includes('backup-daily-checkins'), 'preload check-in backup IPC');
assert.ok(pre.includes('restore-daily-checkins'), 'preload check-in restore IPC');
assert.ok(pre.includes('backup-deck-layout'), 'preload deck layout backup IPC');
assert.ok(pre.includes('restore-deck-layout'), 'preload deck layout restore IPC');

assert.ok(html.includes('menu-tools-watch-streak'), 'watch streak alerts menu item');
assert.ok(html.includes('menu-tools-deck-backup'), 'deck layout backup menu item');
assert.ok(html.includes('menu-tools-checkins-backup'), 'check-ins backup menu item');
assert.ok(html.includes('preferences-deck-backup'), 'preferences backup deck layout');
assert.ok(html.includes('preferences-checkins-backup'), 'preferences backup check-ins');
assert.ok(html.includes('menu-help-feedback'), 'help menu feedback item');
assert.ok(html.includes('menu-help-guides'), 'help menu setup guides item');
assert.ok(pre.includes('feedback-get-state'), 'preload feedback state IPC');
assert.ok(html.includes('vd-packaged-ui.js'), 'packaged UI bootstrap');
assert.ok(html.includes('id="overlay-ai-control-panel"'), 'overlay AI panel id for packaged hide');
assert.ok(html.includes('id="overlay-vtuber-controls"'), 'overlay VTuber section id for packaged hide');

assert.ok(html.includes('ai-llm-provider-select'), 'shared AI provider picker');
assert.ok(html.includes('AI provider (LLM)'), 'shared LLM preferences heading');
assert.ok(html.includes('subscription'), 'API key guides mention subscription ≠ API key');
assert.ok(html.includes('silent'), 'Raven preferences ElevenLabs silent copy');

for (const id of policy.PACKAGED_HIDDEN_ELEMENT_IDS) {
  assert.ok(html.includes(`id="${id}"`) || html.includes(`id='${id}'`), `packaged hide target ${id} exists in HTML`);
}
assert.ok(policy.PACKAGED_OMIT_MENU_LABELS.has('Developer Tools'));
assert.ok(policy.PACKAGED_OMIT_MENU_LABELS.has(policy.RAVEN_OPEN_ENV_MENU_LABEL));

const filtered = policy.filterMenuTemplateForPackaged(
  [{ label: 'Developer Tools' }, { label: 'OK', submenu: [{ label: policy.RAVEN_OPEN_ENV_MENU_LABEL }] }],
  true,
);
assert.strictEqual(filtered.length, 1);
assert.strictEqual(filtered[0].label, 'OK');
assert.strictEqual(filtered[0].submenu.length, 0);

const css = fs.readFileSync(path.join(__dirname, 'public/styles.css'), 'utf8');
assert.ok(css.includes('menu-dropdown-content--scroll'), 'scrollable menu content class');
assert.ok(css.includes('max-height: min(70vh'), 'menu max-height for laptop clipping fix');

console.log('✅ test-menu-paths.js passed');
