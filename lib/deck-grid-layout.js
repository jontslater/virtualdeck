/**
 * Deck grid layout: presets, bounds, pagination slot counts, overflow hints.
 */

const GRID_MIN_ROWS = 1;
const GRID_MAX_ROWS = 8;
const GRID_MIN_COLS = 2;
const GRID_MAX_COLS = 10;

const DECK_GRID_PRESETS = Object.freeze({
  '3x4': { rows: 4, cols: 3, label: '3×4 (12-key keypad — 3 wide × 4 tall)' },
  '4x3': { rows: 3, cols: 4, label: '4×3 (4 wide × 3 tall)' },
  '2x6': { rows: 2, cols: 6, label: '2×6' },
  '5x3-mk2': { rows: 3, cols: 5, label: '5×3 (Stream Deck MK.2)' },
  '8x4-xl': { rows: 4, cols: 8, label: '8×4 (Stream Deck XL)' },
  '3x2-mini': { rows: 2, cols: 3, label: '3×2 (mini)' },
  auto: { rows: null, cols: null, label: 'Auto (fit window)' },
  custom: { rows: null, cols: null, label: 'Custom' },
});

function clampGridDimension(value, min, max) {
  const n = parseInt(value, 10);
  if (!Number.isFinite(n)) return min;
  return Math.min(max, Math.max(min, n));
}

/**
 * @param {object} raw
 * @returns {{ mode: 'auto'|'preset'|'custom', presetId: string|null, rows: number|null, cols: number|null }}
 */
function normalizeDeckGridLayout(raw) {
  if (!raw || typeof raw !== 'object') {
    return { mode: 'auto', presetId: 'auto', rows: null, cols: null };
  }
  const mode = raw.mode === 'preset' || raw.mode === 'custom' ? raw.mode : 'auto';
  if (mode === 'auto') {
    return { mode: 'auto', presetId: 'auto', rows: null, cols: null };
  }
  if (mode === 'preset' && raw.presetId && DECK_GRID_PRESETS[raw.presetId] && raw.presetId !== 'auto' && raw.presetId !== 'custom') {
    const p = DECK_GRID_PRESETS[raw.presetId];
    return {
      mode: 'preset',
      presetId: raw.presetId,
      rows: p.rows,
      cols: p.cols,
    };
  }
  const rows = clampGridDimension(raw.rows, GRID_MIN_ROWS, GRID_MAX_ROWS);
  const cols = clampGridDimension(raw.cols, GRID_MIN_COLS, GRID_MAX_COLS);
  return { mode: 'custom', presetId: 'custom', rows, cols };
}

/**
 * @param {{ mode: string, rows: number|null, cols: number|null }} layout
 */
function isFixedDeckGrid(layout) {
  const n = normalizeDeckGridLayout(layout);
  return n.mode !== 'auto' && n.rows != null && n.cols != null;
}

/**
 * @param {{ mode: string, rows: number|null, cols: number|null }} layout
 * @returns {number|null} slots per page when fixed; null when auto
 */
function fixedSlotsPerPage(layout) {
  const n = normalizeDeckGridLayout(layout);
  if (!isFixedDeckGrid(n)) return null;
  return n.rows * n.cols;
}

/**
 * @param {number} deckButtonCount buttons excluding add card
 * @param {{ mode: string, rows: number|null, cols: number|null }} layout
 * @returns {{ overflow: boolean, pages: number, slotsPerPage: number, message: string|null }}
 */
function describeDeckGridOverflow(deckButtonCount, layout) {
  const slots = fixedSlotsPerPage(layout);
  if (slots == null) {
    return { overflow: false, pages: 0, slotsPerPage: 0, message: null };
  }
  const count = Math.max(0, deckButtonCount);
  // Pagination DOM includes the add card as one slot on page 1
  const domSlotsFirstPage = slots;
  const pages = Math.max(1, Math.ceil((count + 1) / slots));
  const overflow = count + 1 > slots;
  let message = null;
  if (overflow) {
    const hidden = count + 1 - slots * (pages > 1 ? 1 : 1);
    message =
      `This grid shows ${slots} cells per page (${layout.rows || normalizeDeckGridLayout(layout).rows}×${layout.cols || normalizeDeckGridLayout(layout).cols}). ` +
      `You have ${count} deck button${count === 1 ? '' : 's'} plus Add — extra buttons stay on additional pages and are not removed.`;
    if (pages > 1) {
      message += ` (${pages} pages)`;
    }
    void hidden;
  }
  return { overflow, pages, slotsPerPage: domSlotsFirstPage, message };
}

/**
 * Global index in .sound-card list (includes add card) for a page cell.
 * @param {number} pageStart index of first card on page
 * @param {number} cellIndex 0..slotsPerPage-1
 */
function cellToGlobalInsertIndex(pageStart, cellIndex) {
  return pageStart + Math.max(0, cellIndex);
}

/**
 * Move card in ordered list to insert before targetGlobalIndex.
 * @param {HTMLElement[]} cards
 * @param {HTMLElement} dragged
 * @param {number} targetGlobalIndex
 * @returns {HTMLElement[]}
 */
function reorderCardList(cards, dragged, targetGlobalIndex) {
  const list = cards.slice();
  const from = list.indexOf(dragged);
  if (from < 0) return list;
  list.splice(from, 1);
  let insertAt = targetGlobalIndex;
  if (from < insertAt) insertAt -= 1;
  insertAt = Math.max(0, Math.min(list.length, insertAt));
  list.splice(insertAt, 0, dragged);
  return list;
}

module.exports = {
  GRID_MIN_ROWS,
  GRID_MAX_ROWS,
  GRID_MIN_COLS,
  GRID_MAX_COLS,
  DECK_GRID_PRESETS,
  clampGridDimension,
  normalizeDeckGridLayout,
  isFixedDeckGrid,
  fixedSlotsPerPage,
  describeDeckGridOverflow,
  cellToGlobalInsertIndex,
  reorderCardList,
};