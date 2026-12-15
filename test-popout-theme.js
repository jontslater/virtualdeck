'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { buildSkinInjectCss, isBuiltInTheme } = require('./lib/popouts/skin-inject');

assert.ok(!isBuiltInTheme('christmas'), 'christmas is a skin id');
assert.ok(isBuiltInTheme('dark'), 'dark is built-in');

const christmas = JSON.parse(fs.readFileSync(path.join(__dirname, 'skins', 'christmas.json'), 'utf8'));
const css = buildSkinInjectCss(christmas);
assert.ok(css.includes(':root'), 'variables block');
assert.ok(css.includes('--bg-primary'), 'bg primary variable');
assert.ok(css.includes('#twitch-chat-messages') || christmas.css.includes('#twitch-chat-messages'), 'chat styling');

const popoutTheme = fs.readFileSync(
  path.join(__dirname, 'public', 'popouts', 'popout-theme.js'),
  'utf8',
);
assert.ok(popoutTheme.includes('vd-skin-styles'), 'injects skin style element');
assert.ok(popoutTheme.includes('virtualdeck-theme-v1'), 'uses main theme storage key');
assert.ok(popoutTheme.includes('initPopoutTheme'), 'exports init');

const shell = fs.readFileSync(path.join(__dirname, 'public', 'popouts', 'shell.html'), 'utf8');
assert.ok(shell.includes('popout-theme.js'), 'shell loads popout-theme');

const mainSrc = fs.readFileSync(path.join(__dirname, 'main.js'), 'utf8');
assert.ok(mainSrc.includes('publishThemeToAllRenderers'), 'main broadcasts themes');
assert.ok(mainSrc.includes('enrichButtonForPopout'), 'main enriches pop-out buttons');

console.log('test-popout-theme: OK');