#!/usr/bin/env node
const assert = require('assert');
const { getVariablesForCatalog, COUNTER_MESSAGE } = require('./lib/message-variable-catalog');
const fs = require('fs');
const path = require('path');

const counterVars = getVariablesForCatalog('counter-message');
assert.strictEqual(counterVars.length, COUNTER_MESSAGE.length);
assert.ok(counterVars.some((v) => v.token === 'count'));

const html = fs.readFileSync(path.join(__dirname, 'public/index.html'), 'utf8');
const pickerJs = fs.readFileSync(path.join(__dirname, 'public/variable-picker.js'), 'utf8');
const pickerCss = fs.readFileSync(path.join(__dirname, 'public/variable-picker.css'), 'utf8');
assert.ok(pickerJs.includes('initDefaultPickers'));
assert.ok(pickerJs.includes('vd-var-brace-btn'));
assert.ok(pickerJs.includes('vd-var-preview'));
assert.ok(pickerJs.includes("label: \"Viewer's name\""));
assert.ok(!pickerJs.includes('+ Variable'));
assert.ok(pickerCss.includes('.vd-var-input-shell'));
assert.ok(pickerJs.includes('daily-checkin-chat-response'));
assert.ok(pickerJs.includes('alert-text'));
assert.ok(pickerJs.includes('commercial-chat-message'));
assert.ok(pickerJs.includes('raid-shoutout-template'));
assert.ok(pickerJs.includes("'raid-shoutout'"));
assert.ok(pickerJs.includes("'watch-streak'"));
assert.ok(pickerJs.includes('attachToField'));
assert.ok(!html.includes('counters-sample-chat-text'));

assert.ok(html.includes('menu-tools-counters'));
assert.ok(html.includes('counters-panel-modal'));
assert.ok(html.includes('variable-picker.js'));

console.log('✅ test-variable-picker-catalog.js passed');