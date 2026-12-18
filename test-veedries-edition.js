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
assert.ok(splash.includes('#070605') || splash.includes('--base: #070605'), 'splash near-black bg');
assert.ok(splash.includes('#41C4EC') || splash.includes('--cyan: #41C4EC'), 'splash cyan loader');
assert.ok(splash.includes('#F4CE25') || splash.includes('--yellow: #F4CE25'), 'splash yellow subtitle');
assert.ok(splash.includes('puppy-wave.svg'), 'splash uses waving puppy');
assert.ok(splash.includes('pixel-heart.svg'), 'splash uses pixel hearts');
assert.ok(splash.includes('v-monogram-tile.svg'), 'splash uses V monogram tile');

const mainSrc = fs.readFileSync(path.join(__dirname, 'main.js'), 'utf8');
assert.ok(mainSrc.includes("require('./lib/edition')"), 'main loads edition module');
assert.ok(mainSrc.includes('createSplashWindow'), 'main creates splash');
assert.ok(mainSrc.includes('closeSplashWindow'), 'main closes splash');
assert.ok(mainSrc.includes('Virtualdeck Veedries edition') || mainSrc.includes('edition.windowTitle'));

const scriptSrc = fs.readFileSync(path.join(__dirname, 'public', 'script.js'), 'utf8');
assert.ok(
  scriptSrc.includes("themeToApply = profile.uiSettings.theme || 'veedries'"),
  'renderer defaults to veedries skin',
);
assert.ok(scriptSrc.includes("this.currentTheme = 'veedries'"), 'ThemeManager defaults to veedries');

assert.ok(fs.existsSync(path.join(__dirname, 'skins', 'veedries.json')), 'bundled veedries skin');

console.log('✅ test-veedries-edition.js passed');
