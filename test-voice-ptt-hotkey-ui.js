#!/usr/bin/env node
/** Voice commands panel: press-to-bind PTT hotkey UI wiring. */
const assert = require('assert');
const fs = require('fs');

const html = fs.readFileSync('public/index.html', 'utf8');
const script = fs.readFileSync('public/script.js', 'utf8');
const css = fs.readFileSync('public/styles.css', 'utf8');
const preload = fs.readFileSync('preload.js', 'utf8');

assert.ok(html.includes('id="ai-voice-ptt-hotkey"'), 'PTT hotkey input');
assert.ok(html.includes('id="ai-voice-ptt-hotkey-default"'), 'PTT default button');
assert.ok(html.includes('id="ai-voice-ptt-hotkey-status"'), 'PTT hotkey status');
assert.ok(html.includes('readonly'), 'PTT hotkey is read-only (capture via focus)');
assert.ok(css.includes('#ai-voice-ptt-hotkey.capturing'), 'capturing outline');

assert.ok(script.includes('initVoicePttHotkeyCapture'), 'capture initializer');
assert.ok(script.includes('VDMacroHotkeys.acceleratorFromKeyEvent'), 'shared accelerator builder');
assert.ok(script.includes('disableVoicePtt'), 'pause PTT while capturing');
assert.ok(script.includes("PTT_DEFAULT_HOTKEY = 'Ctrl+Shift+Space'"), 'default hotkey constant');

assert.ok(preload.includes('disable-voice-ptt'), 'preload IPC for PTT suspend');
assert.ok(preload.includes('enable-voice-ptt'), 'preload IPC for PTT resume');

console.log('✅ test-voice-ptt-hotkey-ui.js passed');