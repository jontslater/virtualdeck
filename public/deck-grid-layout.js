// Browser copy of lib/deck-grid-layout.js (keep in sync)
(function (global) {
  const GRID_MIN_ROWS = 1;
  const GRID_MAX_ROWS = 8;
  const GRID_MIN_COLS = 2;
  const GRID_MAX_COLS = 10;

  const DECK_GRID_PRESETS = {
    '3x4': { rows: 4, cols: 3, label: '3×4 (12-key keypad — 3 wide × 4 tall)' },
    '4x3': { rows: 3, cols: 4, label: '4×3 (4 wide × 3 tall)' },
    '2x6': { rows: 2, cols: 6, label: '2×6' },
    '5x3-mk2': { rows: 3, cols: 5, label: '5×3 (Stream Deck MK.2)' },
    '8x4-xl': { rows: 4, cols: 8, label: '8×4 (Stream Deck XL)' },
    '3x2-mini': { rows: 2, cols: 3, label: '3×2 (mini)' },
    auto: { rows: null, cols: null, label: 'Auto (fit window)' },
    custom: { rows: null, cols: null, label: 'Custom' },
  };

  function clampGridDimension(value, min, max) {
    const n = parseInt(value, 10);
    if (!Number.isFinite(n)) return min;
    return Math.min(max, Math.max(min, n));
  }

  function normalizeDeckGridLayout(raw) {
    if (!raw || typeof raw !== 'object') {
      return { mode: 'auto', presetId: 'auto', rows: null, cols: null };
    }
    const mode = raw.mode === 'preset' || raw.mode === 'custom' ? raw.mode : 'auto';
    if (mode === 'auto') {
      return { mode: 'auto', presetId: 'auto', rows: null, cols: null };
    }
    if (
      mode === 'preset' &&
      raw.presetId &&
      DECK_GRID_PRESETS[raw.presetId] &&
      raw.presetId !== 'auto' &&
      raw.presetId !== 'custom'
    ) {
      const p = DECK_GRID_PRESETS[raw.presetId];
      return { mode: 'preset', presetId: raw.presetId, rows: p.rows, cols: p.cols };
    }
    const rows = clampGridDimension(raw.rows, GRID_MIN_ROWS, GRID_MAX_ROWS);
    const cols = clampGridDimension(raw.cols, GRID_MIN_COLS, GRID_MAX_COLS);
    return { mode: 'custom', presetId: 'custom', rows, cols };
  }

  function isFixedDeckGrid(layout) {
    const n = normalizeDeckGridLayout(layout);
    return n.mode !== 'auto' && n.rows != null && n.cols != null;
  }

  function fixedSlotsPerPage(layout) {
    const n = normalizeDeckGridLayout(layout);
    if (!isFixedDeckGrid(n)) return null;
    return n.rows * n.cols;
  }

  function describeDeckGridOverflow(deckButtonCount, layout) {
    const slots = fixedSlotsPerPage(layout);
    if (slots == null) {
      return { overflow: false, pages: 0, slotsPerPage: 0, message: null };
    }
    const count = Math.max(0, deckButtonCount);
    const pages = Math.max(1, Math.ceil((count + 1) / slots));
    const overflow = count + 1 > slots;
    let message = null;
    if (overflow) {
      const n = normalizeDeckGridLayout(layout);
      message =
        `This grid shows ${slots} cells per page (${n.rows}×${n.cols}). ` +
        `You have ${count} deck button${count === 1 ? '' : 's'} plus Add — extras stay on additional pages and are not removed` +
        (pages > 1 ? ` (${pages} pages).` : '.');
    }
    return { overflow, pages, slotsPerPage: slots, message };
  }

  function cellToGlobalInsertIndex(pageStart, cellIndex) {
    return pageStart + Math.max(0, cellIndex);
  }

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

  const api = {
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

  global.vdDeckGridLayout = api;
})(typeof window !== 'undefined' ? window : global);