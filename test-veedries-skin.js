#!/usr/bin/env node
'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');

const skinPath = path.join(__dirname, 'skins', 'veedries.json');
const raw = fs.readFileSync(skinPath, 'utf8');
const skin = JSON.parse(raw);

const LAYOUT_SELECTORS = ['#sound-grid', '.stats-grid', '.stat-content'];

const PALETTE = [
  '#16142A',
  '#1E1B38',
  '#332066',
  '#3D2878',
  '#D0D2D3',
  '#41C4EC',
  '#7EE9F9',
  '#93EFDC',
  '#15224A',
  '#F4CE25',
  '#C2FE13',
  '#5D3FFF',
];

function parseHex(hex) {
  const h = hex.replace('#', '');
  return [
    parseInt(h.slice(0, 2), 16),
    parseInt(h.slice(2, 4), 16),
    parseInt(h.slice(4, 6), 16),
  ];
}

function relativeLuminance(hex) {
  const channels = parseHex(hex).map((c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
}

function contrastRatio(fgHex, bgHex) {
  const l1 = relativeLuminance(fgHex);
  const l2 = relativeLuminance(bgHex);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

function assertAa(label, fg, bg, min = 4.5) {
  const ratio = contrastRatio(fg, bg);
  assert.ok(
    ratio >= min,
    `${label}: contrast ${ratio.toFixed(2)}:1 (need ${min}:1) for ${fg} on ${bg}`,
  );
}

assert.strictEqual(skin.name, 'Veedries');
assert.ok(skin.version);
assert.ok(skin.description && /Veedries/i.test(skin.description));
assert.ok(skin.components && typeof skin.components === 'object');
assert.ok(skin.css && typeof skin.css === 'string');

for (const selector of LAYOUT_SELECTORS) {
  assert.ok(!skin.components[selector], `skin must not override layout selector ${selector}`);
}

for (const hex of PALETTE) {
  assert.ok(raw.includes(hex), `palette color ${hex} appears in skin`);
}

assert.ok(!raw.includes('#070605'), 'pitch-black #070605 removed from skin');
assert.ok(!raw.includes('#000014'), 'pitch-black #000014 removed from skin');
assert.ok(!/puppy|pixel-heart|bear/i.test(raw), 'no puppy/bear/heart assets in skin');
assert.ok(!/\burl\((?!data:image)/i.test(raw), 'only data:image url() references');
assert.ok(!skin.components['.main-content'], 'must not box the deck/chat main-content area');
assert.ok(skin.components['.sound-card'], 'sound card styling');
assert.ok(skin.components['#twitch-stats-container'], 'stats container');
assert.ok(skin.components['.stat-item'], 'stat item colors');
assert.ok(skin.components['.sound-hotkey'], 'hotkey badge styling');
assert.ok(skin.css.includes('#twitch-chat-container'), 'chat container rules in css');
assert.ok(skin.css.includes('16142A') || skin.css.includes('#16142A'), 'lightened base in css');
assert.ok(raw.includes('base64,'), 'svg assets use base64 data urls');
assert.ok(skin.variables['--master-volume-track'], 'master volume track variable');
assert.ok(skin.variables['--master-volume-thumb'], 'master volume thumb variable');
assert.ok(
  JSON.stringify(skin.components['.sound-card']).includes('D0D2D3') ||
    JSON.stringify(skin.components['.sound-card']).includes('#D0D2D3'),
  'silver deck button fill',
);
assert.ok(
  !skin.css.match(/#[0-9A-Fa-f]{3,8}\s+[#.[]/),
  'injected skin css rules must close before the next selector',
);

const assetsDir = path.join(__dirname, 'skins', 'veedries-assets');
assert.ok(fs.existsSync(path.join(assetsDir, 'v-lightbulb-logo.svg')), 'V lightbulb logo asset');
const logo = fs.readFileSync(path.join(assetsDir, 'v-lightbulb-logo.svg'), 'utf8');
assert.ok(logo.includes('<svg'), 'logo is svg');
assert.ok(/lightbulb|Veedries|letter "V"|Bold V/i.test(logo) || logo.includes('M54 48 L80 108'), 'logo contains V mark');
assert.ok(!fs.existsSync(path.join(assetsDir, 'puppy-wave.svg')), 'puppy assets removed');
assert.ok(!fs.existsSync(path.join(assetsDir, 'pixel-heart.svg')), 'heart assets removed');

assert.ok(skin.css.includes('app-menu-logo') || skin.components['.app-menu-logo'], 'menu logo themed');

assertAa('White label on lightened base', '#FFFFFF', '#16142A');
assertAa('Silver text on panel', '#D0D2D3', '#1E1B38');
assertAa('Navy on cyan hotkey', '#15224A', '#41C4EC');
assertAa('Cyan accent on raised purple', '#41C4EC', '#332066');

console.log('✅ test-veedries-skin.js passed');
