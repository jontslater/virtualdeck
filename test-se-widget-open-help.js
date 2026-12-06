#!/usr/bin/env node
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { SE_WIDGET_HELP_URL } = require('./lib/se-widget/constants');

assert.strictEqual(
  SE_WIDGET_HELP_URL,
  'https://virtualdeck.app/help/custom-goal-widget',
);

const main = fs.readFileSync(path.join(__dirname, 'main.js'), 'utf8');
assert.ok(main.includes("ipcMain.handle('se-widget-open-help'"));
assert.ok(main.includes('shell.openExternal(SE_WIDGET_HELP_URL)'));

console.log('✅ test-se-widget-open-help.js passed');