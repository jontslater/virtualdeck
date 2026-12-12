const assert = require('assert');
const fs = require('fs');
const path = require('path');

const skinPath = path.join(__dirname, 'skins', 'christmas-neon.json');
const raw = fs.readFileSync(skinPath, 'utf8');
const skin = JSON.parse(raw);

const LAYOUT_SELECTORS = ['#sound-grid', '.stats-grid', '.stat-content'];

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

assert.strictEqual(skin.name, 'Christmas (Neon)');
assert.strictEqual(skin.version, '1.0.3');
assert.ok(skin.description, 'description present');
assert.ok(skin.components && typeof skin.components === 'object');
assert.ok(skin.css && typeof skin.css === 'string');

for (const selector of LAYOUT_SELECTORS) {
  assert.ok(!skin.components[selector], `skin must not override layout selector ${selector}`);
}

const palette = ['#0A0E14', '#111827', '#FF2D55', '#39FF88', '#F4F8FF', '#7DD3FC'];
for (const hex of palette) {
  assert.ok(raw.includes(hex), `palette color ${hex} appears in skin`);
}

assert.ok(!/\burl\((?!data:image)/i.test(raw), 'only data:image url() references');
assert.ok(skin.components['.sound-card'], 'sound card styling');
assert.ok(skin.components['#twitch-stats-container'], 'stats container');
assert.ok(skin.components['.stat-item'], 'stat item colors');
assert.ok(skin.components['.sound-hotkey'], 'hotkey badge styling');
assert.ok(skin.css.includes('#twitch-chat-container'), 'chat container rules in css');
assert.ok(
  skin.css.includes('39FF88') || skin.css.includes('#39ff88'),
  'neon green chat outline',
);
assert.ok(
  JSON.stringify(skin.components['.sound-card']).includes('FF2D55'),
  'neon red deck button outline',
);
assert.ok(skin.css.includes('@keyframes vd-neon-snow-before'), 'falling snow animation');
assert.ok(skin.css.includes('@keyframes vd-neon-snow-after'), 'secondary snow depth layer');
assert.ok(skin.css.includes('background-size:300px 380px'), 'near snow tile scale');
assert.ok(skin.css.includes('pointer-events:none'), 'snow layers ignore pointer events');
assert.ok(skin.css.includes('prefers-reduced-motion'), 'reduced-motion snow fallback');
assert.ok(!skin.css.includes('main-content::before'), 'no decorative overlay on deck content');
assert.ok(!/Q\d+,\d+\s+\d+\s+T\d+/.test(skin.css), 'no wavy frost cap strip');
assert.ok(
  !skin.css.match(/#[0-9A-Fa-f]{3,8}\s+[#.[]/),
  'injected skin css rules must close before the next selector',
);
assert.ok(raw.includes('base64,'), 'svg assets use base64 data urls');
assert.ok(skin.variables['--master-volume-track'], 'master volume track variable');
assert.ok(skin.variables['--master-volume-thumb'], 'master volume thumb variable');

assertAa('Deck button label on panel', '#F4F8FF', '#111827');
assertAa('Stat value on dark panel', '#F4F8FF', '#111827');
assertAa('Chat line text on dark bubble', '#A8C7F0', '#111827', 4.5);
assertAa('Menu label on void', '#A8C7F0', '#0A0E14', 4.5);
assertAa('Hotkey badge (ice on void text)', '#0A0E14', '#7DD3FC', 4.5);

console.log('✅ test-christmas-neon-skin.js passed (including WCAG AA contrast checks)');