#!/usr/bin/env node
/**
 * Static checks for menu IA first pass: job-based menus + scrollable max-height.
 */
const assert = require('assert');
const fs = require('fs');
const path = require('path');

const html = fs.readFileSync(path.join(__dirname, 'public/index.html'), 'utf8');
const css = fs.readFileSync(path.join(__dirname, 'public/styles.css'), 'utf8');
const guides = fs.readFileSync(path.join(__dirname, 'public/data/setup-guides.json'), 'utf8');

const requiredMenus = [
  'menu-file',
  'menu-deck',
  'menu-alerts',
  'menu-chat',
  'menu-stream',
  'menu-raven',
  'menu-look',
  'menu-settings',
  'menu-help',
];
for (const id of requiredMenus) {
  assert.ok(html.includes(`id="${id}"`), `missing top menu ${id}`);
}

assert.ok(html.includes('menu-tools-talk-reminders'), 'Talk Reminders reachable');
assert.ok(html.includes('menu-stream-talk-reminders-toggle'), 'Talk Reminders on/off toggle');
assert.ok(html.includes('menu-tools-subathon'), 'Subathon reachable');
assert.ok(html.includes('menu-tools-hydration'), 'Hydration reachable');
assert.ok(html.includes('menu-tools-overlay'), 'Overlays reachable');
assert.ok(html.includes('menu-tools-twitch-activity'), 'Twitch Setup in title bar');
assert.ok(html.includes('menu-tools-themes-container'), 'themes under Look still wired');

assert.ok(!guides.includes('Tools →'), 'setup guides should not reference Tools →');
assert.ok(!guides.includes('Edit → Preferences'), 'setup guides should use Settings → Preferences');

assert.ok(css.includes('.menu-dropdown.menu-dropdown--anchored'), 'anchored menus');
assert.ok(css.includes('menu-dropdown-content--scroll'), 'scrollable content');
assert.ok(/max-height:\s*min\(70vh/.test(css), 'max-height protects 1366x768');

console.log('✅ test-menu-ia-layout.js passed');
