#!/usr/bin/env node
const assert = require('assert');
const {
  applySubathonSkinPreset,
  resolveSubathonBackgroundRgba,
  SUBATHON_LAYOUT_PRESETS,
} = require('./lib/subathon-appearance-presets');

assert.ok(SUBATHON_LAYOUT_PRESETS.includes('neon'));
const xmas = applySubathonSkinPreset('christmas-neon', {});
assert.strictEqual(xmas.layoutStyle, 'neon');
assert.strictEqual(xmas.labelText, 'HOLIDAY SUBATHON');

const bg = resolveSubathonBackgroundRgba({
  backgroundColor: '#0c1018',
  backgroundOpacity: 50,
  backgroundTransparent: false,
});
assert.match(bg, /rgba\(12, 16, 24, 0\.50\)/);

const transparent = resolveSubathonBackgroundRgba({ backgroundTransparent: true });
assert.strictEqual(transparent, 'transparent');

console.log('✅ test-subathon-appearance.js passed');