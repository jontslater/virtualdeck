#!/usr/bin/env node
const assert = require('assert');
const { tokenizeHotkeyWords } = require('./lib/popouts/hotkey-display');

assert.deepStrictEqual(tokenizeHotkeyWords('Ctrl+Shift+1'), ['Ctrl', 'Shift', '1']);
assert.deepStrictEqual(tokenizeHotkeyWords('Ctrl + Shift + 2'), ['Ctrl', 'Shift', '2']);
assert.deepStrictEqual(tokenizeHotkeyWords('Alt+F9'), ['Alt', 'F9']);
assert.deepStrictEqual(tokenizeHotkeyWords('Ctrl+Shift+Alt+F12'), [
  'Ctrl',
  'Shift',
  'Alt',
  'F12',
]);
assert.deepStrictEqual(tokenizeHotkeyWords('Page Down'), ['Page', 'Down']);
assert.deepStrictEqual(tokenizeHotkeyWords('Ctrl+Page Down'), ['Ctrl', 'Page', 'Down']);

console.log('✅ test-hotkey-display.js passed');