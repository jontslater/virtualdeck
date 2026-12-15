#!/usr/bin/env node
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const {
  isHiddenSkinId,
  syncBundledSkins,
  listAvailableSkins,
} = require('./lib/skins-catalog');

assert.strictEqual(isHiddenSkinId('thanksgiving'), true);
assert.strictEqual(isHiddenSkinId('christmas-neon'), false);

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'vd-skins-cat-'));
const userSkins = path.join(tmp, 'skins');
fs.mkdirSync(userSkins);
fs.writeFileSync(
  path.join(userSkins, 'christmas.json'),
  JSON.stringify({ name: 'Christmas (Cartoon)', version: '1.0.0' }),
);

const bundled = path.join(__dirname, 'skins');
const { copied } = syncBundledSkins(bundled, userSkins);
assert.ok(
  copied.some((p) => p.includes('christmas-neon')),
  'upgrade sync copies christmas-neon.json',
);

const skins = listAvailableSkins(userSkins);
assert.ok(skins.some((s) => s.id === 'christmas-neon'), 'christmas-neon listed');
assert.ok(skins.some((s) => s.id === 'christmas'), 'christmas listed');
assert.ok(!skins.some((s) => s.id === 'thanksgiving'), 'thanksgiving hidden from Themes');

const licenseUi = fs.readFileSync(path.join(__dirname, 'public/license-ui.js'), 'utf8');
assert.ok(licenseUi.includes('showLicenseFeedback'), 'license feedback helper');
assert.ok(licenseUi.includes('Pro activated'), 'activate success copy');
assert.ok(licenseUi.includes('licenseRevalidate'), 're-check wired');

const raidUi = fs.readFileSync(path.join(__dirname, 'public/raid-shoutout-ui.js'), 'utf8');
assert.ok(raidUi.includes('fileInput.required = false'), 'raid form clears required file input');

const dragCss = fs.readFileSync(path.join(__dirname, 'public/styles.css'), 'utf8');
assert.ok(dragCss.includes('body.vd-dragging .drop-slot.drop-slot-cell'), 'drag cells enable on drag');

const popCss = fs.readFileSync(path.join(__dirname, 'public/popouts/popout.css'), 'utf8');
assert.ok(/\.popout-box-buttons-row\s*\{[^}]*flex-wrap:\s*wrap/s.test(popCss), 'popout buttons wrap');
assert.ok(!/overflow-x:\s*auto/.test(popCss.match(/\.popout-box-buttons-row\s*\{[^}]*\}/s)?.[0] || ''), 'popout buttons no H-scroll');

const mainDeckCss = fs.readFileSync(path.join(__dirname, 'public/styles.css'), 'utf8');
assert.ok(
  /#sound-grid\s*\{[^}]*grid-template-columns:\s*repeat\(\s*auto-fit/s.test(mainDeckCss),
  'main deck keeps CSS grid auto-fit columns'
);
assert.ok(
  !/\.popout-box-buttons-row/.test(mainDeckCss),
  'main styles.css does not redefine pop-out button wrap'
);

console.log('✅ test-skins-catalog.js passed');
