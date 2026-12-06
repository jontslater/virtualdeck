#!/usr/bin/env node
const assert = require('assert');
const {
  cellToGlobalInsertIndex,
  computeCellSlotRect,
  reorderCardList,
} = require('./lib/deck-drag-slots');
const { describeDeckGridOverflow } = require('./lib/deck-grid-layout');

assert.strictEqual(cellToGlobalInsertIndex(12, 0), 12);

const rect = computeCellSlotRect(
  { left: 0, top: 0, width: 400, height: 400 },
  { left: 50, top: 80, width: 92, height: 92 },
  3,
  4,
  5,
  10,
);
assert.ok(rect.width === 92);
assert.ok(rect.left >= 0);

const cards = [{ id: 'a' }, { id: 'b' }, { id: 'c' }];
assert.deepStrictEqual(
  reorderCardList(cards, cards[2], 0).map((x) => x.id),
  ['c', 'a', 'b'],
);

const twelveKey = { mode: 'preset', presetId: '3x4', rows: 4, cols: 3 };
const overflow = describeDeckGridOverflow(20, twelveKey);
assert.strictEqual(overflow.slotsPerPage, 12);
assert.strictEqual(overflow.overflow, true);

console.log('✅ test-deck-drag-reorder.js passed');