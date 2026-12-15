#!/usr/bin/env node
const assert = require('assert');
const fs = require('fs');
const path = require('path');

const html = fs.readFileSync(path.join(__dirname, 'public/index.html'), 'utf8');
const script = fs.readFileSync(path.join(__dirname, 'public/script.js'), 'utf8');

assert.ok(html.includes('id="deck-grid-preset"'), 'deck grid preset control');
assert.ok(html.includes('deck-grid-toolbar-controls'), 'deck grid picker on layout bar');
assert.ok(html.includes('id="toggle-drag-mode"'), 'edit layout toggle');
assert.ok(html.includes('deck-chat-sync.js'), 'deck/chat layout sync script');
assert.ok(html.includes('Edit layout'), 'edit layout toggle label');
assert.ok(html.indexOf('deck-grid-layout.js') < html.indexOf('script.js'), 'deck grid scripts before script.js');

assert.ok(script.includes('handleLayoutKeyboard'), 'keyboard reorder fallback');
assert.ok(script.includes('vdDeckGrid'), 'deck grid layout API');
assert.ok(script.includes('deckGridLayout'), 'persist deck grid in uiSettings');

console.log('✅ test-deck-drag-grid-dom.js passed');