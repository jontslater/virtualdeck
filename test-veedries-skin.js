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
  '#070605',
  '#000014',
  '#23064B',
  '#D0D2D3',
  '#41C4EC',
  '#7EE9F9',
  '#93EFDC',
  '#15224A',
  '#F4CE25',
  '#C2FE13',
  '#5D3FFF',
  '#DB80B1',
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

assert.ok(!/\burl\((?!data:image)/i.test(raw), 'only data:image url() references');
assert.ok(skin.components['.sound-card'], 'sound card styling');
assert.ok(skin.components['#twitch-stats-container'], 'stats container');
assert.ok(skin.components['.stat-item'], 'stat item colors');
assert.ok(skin.components['.sound-hotkey'], 'hotkey badge styling');
assert.ok(skin.css.includes('#twitch-chat-container'), 'chat container rules in css');
assert.ok(skin.css.includes('070605') || skin.css.includes('#070605'), 'near-black base in css');
assert.ok(skin.css.includes('pointer-events:none'), 'backdrop ignores pointer events');
assert.ok(raw.includes('base64,'), 'svg assets use base64 data urls');
assert.ok(skin.variables['--master-volume-track'], 'master volume track variable');
assert.ok(skin.variables['--master-volume-thumb'], 'master volume thumb variable');
assert.ok(
  JSON.stringify(skin.components['.sound-card']).includes('D0D2D3') ||
    JSON.stringify(skin.components['.sound-card']).includes('#D0D2D3'),
  'silver deck button fill',
);
assert.ok(
  JSON.stringify(skin.components['.sound-card']).includes('3px solid #000') ||
    JSON.stringify(skin.components['.sound-card']).includes('3px solid #000000'),
  'chunky black outline on deck buttons',
);
assert.ok(
  !skin.css.match(/#[0-9A-Fa-f]{3,8}\s+[#.[]/),
  'injected skin css rules must close before the next selector',
);

const assetsDir = path.join(__dirname, 'skins', 'veedries-assets');
for (const file of ['puppy-wave.svg', 'puppy-sit.svg', 'pixel-heart.svg', 'v-monogram-tile.svg']) {
  const p = path.join(assetsDir, file);
  assert.ok(fs.existsSync(p), `asset ${file} exists`);
  const svg = fs.readFileSync(p, 'utf8');
  assert.ok(svg.includes('<svg'), `${file} is svg`);
  assert.ok(!svg.includes('emotes_panels_sheet'), `${file} is original artwork`);
}

assertAa('White label on near-black', '#FFFFFF', '#070605');
assertAa('Silver text on panel', '#D0D2D3', '#000014');
assertAa('Navy on cyan hotkey', '#15224A', '#41C4EC');
assertAa('Cyan accent on purple raise', '#41C4EC', '#23064B');

console.log('✅ test-veedries-skin.js passed');
