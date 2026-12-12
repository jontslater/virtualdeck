#!/usr/bin/env node
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const {
  CHRISTMAS_NEON_SKIN_ID,
  SNOW_OFF_HTML_CLASS,
  STORAGE_KEY,
  UI_SETTINGS_KEY,
  isChristmasNeonSkin,
  normalizeChristmasNeonSnowEnabled,
  shouldApplySnowOffClass,
  shouldShowSnowToggle,
} = require('./lib/christmas-neon-snow');

assert.strictEqual(CHRISTMAS_NEON_SKIN_ID, 'christmas-neon');
assert.strictEqual(SNOW_OFF_HTML_CLASS, 'vd-christmas-neon-snow-off');
assert.strictEqual(STORAGE_KEY, 'virtualdeck-christmas-neon-snow-v1');
assert.strictEqual(UI_SETTINGS_KEY, 'christmasNeonSnow');

assert.strictEqual(isChristmasNeonSkin('christmas-neon'), true);
assert.strictEqual(isChristmasNeonSkin('dark'), false);

assert.strictEqual(normalizeChristmasNeonSnowEnabled(undefined), true);
assert.strictEqual(normalizeChristmasNeonSnowEnabled(null), true);
assert.strictEqual(normalizeChristmasNeonSnowEnabled(true), true);
assert.strictEqual(normalizeChristmasNeonSnowEnabled(false), false);
assert.strictEqual(normalizeChristmasNeonSnowEnabled('false'), false);
assert.strictEqual(normalizeChristmasNeonSnowEnabled('true'), true);

assert.strictEqual(shouldShowSnowToggle('christmas-neon'), true);
assert.strictEqual(shouldShowSnowToggle('dark'), false);

assert.strictEqual(shouldApplySnowOffClass('christmas-neon', true), false);
assert.strictEqual(shouldApplySnowOffClass('christmas-neon', false), true);
assert.strictEqual(shouldApplySnowOffClass('dark', false), false);

const html = fs.readFileSync(path.join(__dirname, 'public/index.html'), 'utf8');
assert.ok(html.includes('id="christmas-neon-snow-control"'), 'snow control in main UI');
assert.ok(html.includes('id="christmas-neon-snow-toggle"'), 'snow checkbox in main UI');
assert.ok(html.includes('christmas-neon-snow.js'), 'christmas-neon-snow lib loads before script.js');
assert.ok(
  html.indexOf('christmas-neon-snow.js') < html.indexOf('script.js'),
  'christmas-neon-snow loads before script.js',
);

const css = fs.readFileSync(path.join(__dirname, 'public/styles.css'), 'utf8');
assert.ok(css.includes(SNOW_OFF_HTML_CLASS), 'snow-off class hides body pseudo-elements');

const mainJs = fs.readFileSync(path.join(__dirname, 'main.js'), 'utf8');
assert.ok(mainJs.includes('christmasNeonSnow'), 'main process persists christmasNeonSnow in uiSettings');

const script = fs.readFileSync(path.join(__dirname, 'public/script.js'), 'utf8');
assert.ok(script.includes('syncChristmasNeonSnowUi'), 'ThemeManager syncs snow toggle UI');
assert.ok(script.includes('setupChristmasNeonSnowToggle'), 'ThemeManager wires snow toggle');
assert.ok(script.includes('christmasNeonSnow'), 'profile save includes christmasNeonSnow');

console.log('✅ test-christmas-neon-snow-toggle.js passed');