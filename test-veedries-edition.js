#!/usr/bin/env node
'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');

const {
  VEEDRIES_EDITION,
  isVeedriesEdition,
  getEdition,
  resolveDefaultTheme,
} = require('./lib/edition');

assert.strictEqual(isVeedriesEdition(), true);
assert.strictEqual(getEdition().displayName, 'Virtualdeck Veedries edition');
assert.strictEqual(VEEDRIES_EDITION.defaultThemeId, 'veedries');
assert.strictEqual(resolveDefaultTheme(null), 'veedries');
assert.strictEqual(resolveDefaultTheme(''), 'veedries');
assert.strictEqual(resolveDefaultTheme('christmas-neon'), 'christmas-neon');
assert.ok(VEEDRIES_EDITION.splashMinMs >= 1200 && VEEDRIES_EDITION.splashMinMs <= 1600);
assert.ok(VEEDRIES_EDITION.splashFailsafeMs > VEEDRIES_EDITION.splashMinMs);

const pkg = require('./package.json');
assert.strictEqual(pkg.build.productName, 'Virtualdeck Veedries edition');
assert.strictEqual(pkg.build.appId, 'com.virtualdeck.veedries');
assert.strictEqual(pkg.build.publish.channel, 'veedries');
assert.ok(
  String(pkg.build.win.artifactName).includes('VeedriesEdition'),
  'installer artifactName includes VeedriesEdition',
);
assert.ok(String(pkg.build.win.artifactName).includes('${version}'));
assert.strictEqual(pkg.build.nsis.shortcutName, 'Virtualdeck Veedries edition');

const splashPath = path.join(__dirname, 'public', 'veedries', 'splash.html');
assert.ok(fs.existsSync(splashPath), 'splash.html exists');
const splash = fs.readFileSync(splashPath, 'utf8');
assert.ok(splash.includes('VIRTUALDECK'), 'splash has VIRTUALDECK logo');
assert.ok(splash.includes('Veedries edition'), 'splash has edition subtitle');
assert.ok(splash.includes('#16142A') || splash.includes('--base: #16142A'), 'splash lightened base');
assert.ok(splash.includes('#F4CE25') || splash.includes('--yellow: #F4CE25'), 'splash yellow subtitle');
assert.ok(splash.includes('v-lightbulb-logo.svg'), 'splash uses official V lightbulb logo');
assert.ok(splash.includes('VeedriesScript') || splash.includes('cursive'), 'splash uses cursive subtitle');
assert.ok(!splash.includes('41C4EC'), 'splash has no cyan accent');
assert.ok(!splash.includes('loader'), 'splash has no loading bar');
assert.ok(!/puppy|pixel-heart|bear/i.test(splash), 'splash has no puppy/hearts');
assert.ok(
  fs.existsSync(path.join(__dirname, 'public', 'veedries', 'fonts', 'DancingScript-Bold.ttf')),
  'cursive font bundled',
);

const mainSrc = fs.readFileSync(path.join(__dirname, 'main.js'), 'utf8');
assert.ok(mainSrc.includes("require('./lib/edition')"), 'main loads edition module');
assert.ok(mainSrc.includes('createSplashWindow'), 'main creates splash');
assert.ok(mainSrc.includes('closeSplashWindow'), 'main closes splash');
assert.ok(mainSrc.includes('width: 380') || mainSrc.includes('height: 520'), 'splash is portrait');

const scriptSrc = fs.readFileSync(path.join(__dirname, 'public', 'script.js'), 'utf8');
assert.ok(
  scriptSrc.includes("themeToApply = profile.uiSettings.theme || 'veedries'"),
  'renderer defaults to veedries skin',
);
assert.ok(scriptSrc.includes("this.currentTheme = 'veedries'"), 'ThemeManager defaults to veedries');

assert.ok(fs.existsSync(path.join(__dirname, 'skins', 'veedries.json')), 'bundled veedries skin');
assert.ok(
  fs.existsSync(path.join(__dirname, 'skins', 'veedries-assets', 'v-lightbulb-logo.svg')),
  'bundled V lightbulb logo',
);

console.log('✅ test-veedries-edition.js passed');
