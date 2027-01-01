#!/usr/bin/env node
const assert = require('assert');
const fs = require('fs');
const path = require('path');

console.log('🧪 test-promises-recap-dom.js\n');

const html = fs.readFileSync(path.join(__dirname, 'public', 'index.html'), 'utf8');
assert.ok(html.includes('menu-tools-promises-recap'), 'Stream menu promises recap');
assert.ok(html.includes('menu-stream-promises-recap-toggle'), 'On/off toggle');
assert.ok(html.includes('promises-recap-toolbar-indicator'), 'Live indicator');
assert.ok(html.includes('promises-recap-preferences-section'), 'Settings section');
assert.ok(html.includes('promises-recap-ui.js'), 'UI script');

const css = fs.readFileSync(path.join(__dirname, 'public', 'styles.css'), 'utf8');
assert.ok(css.includes('.promises-recap-indicator'), 'Indicator styles');

console.log('✅ promises recap DOM OK\n');