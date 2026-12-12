#!/usr/bin/env node
const assert = require('assert');
const {
  normalizeDeckGridLayout,
  fixedSlotsPerPage,
  describeDeckGridOverflow,
  clampGridDimension,
  cellToGlobalInsertIndex,
  reorderCardList,
  GRID_MIN_ROWS,
  GRID_MAX_COLS,
} = require('./lib/deck-grid-layout');

assert.deepStrictEqual(normalizeDeckGridLayout(null), {
  mode: 'auto',
  presetId: 'auto',
  rows: null,
  cols: null,
});

const keypad = normalizeDeckGridLayout({ mode: 'preset', presetId: '3x4' });
assert.strictEqual(keypad.rows, 4);
assert.strictEqual(keypad.cols, 3);
assert.strictEqual(fixedSlotsPerPage(keypad), 12);

const fourByThree = normalizeDeckGridLayout({ mode: 'preset', presetId: '4x3' });
assert.strictEqual(fourByThree.rows, 3);
assert.strictEqual(fourByThree.cols, 4);
assert.strictEqual(fixedSlotsPerPage(fourByThree), 12);
assert.notDeepStrictEqual(
  { rows: fourByThree.rows, cols: fourByThree.cols },
  { rows: keypad.rows, cols: keypad.cols },
  '4x3 must differ from 3x4',
);

const mk2 = normalizeDeckGridLayout({ mode: 'preset', presetId: '5x3-mk2' });
assert.strictEqual(mk2.rows, 3);
assert.strictEqual(mk2.cols, 5);
assert.strictEqual(fixedSlotsPerPage(mk2), 15);

const custom = normalizeDeckGridLayout({ mode: 'custom', rows: 99, cols: 1 });
assert.strictEqual(custom.rows, 8);
assert.strictEqual(custom.cols, 2);

assert.strictEqual(clampGridDimension('abc', 2, 10), 2);

const overflow = describeDeckGridOverflow(20, mk2);
assert.strictEqual(overflow.overflow, true);
assert.ok(overflow.message && overflow.message.includes('not removed'));

assert.strictEqual(cellToGlobalInsertIndex(12, 3), 15);

const cards = [{ id: 'a' }, { id: 'b' }, { id: 'c' }];
const moved = reorderCardList(cards, cards[2], 0);
assert.deepStrictEqual(moved.map((c) => c.id), ['c', 'a', 'b']);

console.log('✅ test-deck-grid-layout.js passed');