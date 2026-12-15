/**
 * Dock Twitch chat beside the deck, center the deck+chat row, and fit the grid
 * above bottom chrome (profile panel, pagination, banners) by scaling card size
 * and capping visible rows per page when needed.
 */
(function () {
  const BASE_CARD_PX = 110;
  const MIN_CARD_PX = 68;
  const MAX_CARD_PX = 110;

  function readPxVar(name, fallback) {
    const raw = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
    const n = parseFloat(raw);
    return Number.isFinite(n) ? n : fallback;
  }

  function measureGridPixels(cols, rows, cardSize) {
    const card = cardSize != null ? cardSize : readPxVar('--card-size', BASE_CARD_PX);
    const gap = readPxVar('--card-gap', 16);
    const c = Math.max(1, cols);
    const r = Math.max(1, rows);
    return {
      width: c * card + (c - 1) * gap,
      height: r * card + (r - 1) * gap,
      card,
      gap,
    };
  }

  function activeGridDimensions() {
    const layoutApi = window.vdDeckGridLayout;
    const deck = window.vdDeckGrid;
    if (layoutApi && deck && typeof deck.getLayout === 'function') {
      const layout = deck.getLayout();
      if (layoutApi.isFixedDeckGrid(layout)) {
        const n = layoutApi.normalizeDeckGridLayout(layout);
        return { cols: n.cols, rows: n.rows, fixed: true };
      }
    }
    const cols = typeof window.paginationCols === 'number' && window.paginationCols > 0 ? window.paginationCols : 4;
    const rows = typeof window.paginationRows === 'number' && window.paginationRows > 0 ? window.paginationRows : 3;
    return { cols, rows, fixed: false };
  }

  function getDeckVerticalBudget() {
    const grid = document.getElementById('sound-grid');
    if (!grid) return null;
    const deckTop = grid.getBoundingClientRect().top;
    if (!Number.isFinite(deckTop) || deckTop <= 0) return null;

    let ceiling = window.innerHeight - 20;
    const candidates = [
      document.getElementById('profile-panel'),
      document.getElementById('queue-control-widget'),
      document.getElementById('pagination-controls'),
      document.getElementById('vd-twitch-conn-banner'),
    ];
    for (const el of candidates) {
      if (!el || el.classList.contains('hidden')) continue;
      const r = el.getBoundingClientRect();
      if (r.height < 4) continue;
      if (r.top > deckTop + 24) {
        ceiling = Math.min(ceiling, r.top - 16);
      }
    }
    const availableH = Math.max(100, ceiling - deckTop - 8);
    return { gridTop: deckTop, availableH, ceiling };
  }

  function gridBottomOverlapPx() {
    const grid = document.getElementById('sound-grid');
    const budget = getDeckVerticalBudget();
    if (!grid || !budget) return 0;
    const cards = Array.from(grid.querySelectorAll('.sound-card:not(.page-hidden)'));
    if (!cards.length) return 0;
    const bottom = Math.max(...cards.map((c) => c.getBoundingClientRect().bottom));
    return bottom - (budget.ceiling - 4);
  }

  function fitCardAndRows(cols, layoutRows) {
    const budget = getDeckVerticalBudget();
    const gap = readPxVar('--card-gap', 16);
    let rows = Math.max(1, layoutRows);
    let cardSize = BASE_CARD_PX;

    if (window.innerHeight <= 820 && rows >= 3) {
      rows = 2;
    }

    if (budget) {
      cardSize = Math.floor((budget.availableH - (rows - 1) * gap) / rows);
      cardSize = Math.min(MAX_CARD_PX, Math.max(MIN_CARD_PX, cardSize));

      let blockH = rows * cardSize + (rows - 1) * gap;
      while (rows > 1 && blockH > budget.availableH + 0.5) {
        rows -= 1;
        cardSize = Math.min(
          MAX_CARD_PX,
          Math.max(MIN_CARD_PX, Math.floor((budget.availableH - (rows - 1) * gap) / rows)),
        );
        blockH = rows * cardSize + (rows - 1) * gap;
      }
    }

    document.documentElement.style.setProperty('--card-size', `${cardSize}px`);
    window.__vdViewportMaxRows = rows;
    return { cardSize, displayRows: rows };
  }

  let syncInProgress = false;

  function isAutoDeckLayout() {
    const deck = window.vdDeckGrid;
    const layoutApi = window.vdDeckGridLayout;
    if (!deck || !layoutApi || typeof deck.getLayout !== 'function') return false;
    return !layoutApi.isFixedDeckGrid(deck.getLayout());
  }

  function syncDeckChatLayout() {
    const grid = document.getElementById('sound-grid');
    const chat = document.getElementById('twitch-chat-container');
    if (!grid || !chat || chat.classList.contains('hidden')) return;
    if (!window.__vdProfileDeckGridLoaded) return;
    if (syncInProgress) return;
    syncInProgress = true;
    try {
    if (isAutoDeckLayout()) {
      grid.style.width = '';
      grid.style.maxWidth = '';
      if (typeof window.computePagination === 'function') {
        window.computePagination();
      }
    }

    const { cols, rows: layoutRows } = activeGridDimensions();
    const { displayRows } = fitCardAndRows(cols, layoutRows);
    const rows = Math.min(layoutRows, displayRows);
    const px = measureGridPixels(cols, rows);

    grid.style.flex = '0 0 auto';
    grid.style.width = `${px.width}px`;
    grid.style.maxWidth = `min(${px.width}px, 100%)`;
    grid.style.minHeight = `${px.height}px`;

    if (window.vdDeckGridLayout && window.vdDeckGrid && window.vdDeckGridLayout.isFixedDeckGrid(window.vdDeckGrid.getLayout())) {
      grid.style.gridTemplateRows = `repeat(${rows}, var(--card-size))`;
      grid.dataset.gridRows = String(rows);
    }

    if (!chat.classList.contains('collapsed')) {
      const headerH = 40;
      const chatH = Math.max(px.height, 220);
      chat.style.height = `${chatH}px`;
      chat.style.minHeight = `${chatH}px`;
      const messages = document.getElementById('twitch-chat-messages');
      if (messages) {
        messages.style.maxHeight = `${Math.max(chatH - headerH, 160)}px`;
        messages.style.minHeight = `${Math.max(chatH - headerH, 160)}px`;
      }
    }

    if (typeof window.computePagination === 'function') {
      window.computePagination();
    }
    if (typeof window.renderCurrentPage === 'function') {
      window.renderCurrentPage();
    }

    let guard = 0;
    while (gridBottomOverlapPx() > 0 && guard < 6) {
      guard += 1;
      const cur = readPxVar('--card-size', BASE_CARD_PX);
      const nextRows =
        typeof window.__vdViewportMaxRows === 'number' && window.__vdViewportMaxRows > 1
          ? window.__vdViewportMaxRows - 1
          : 1;
      window.__vdViewportMaxRows = nextRows;
      const shrink = Math.max(MIN_CARD_PX, cur - 6);
      document.documentElement.style.setProperty('--card-size', `${shrink}px`);
      if (window.vdDeckGridLayout && window.vdDeckGrid && window.vdDeckGridLayout.isFixedDeckGrid(window.vdDeckGrid.getLayout())) {
        grid.style.gridTemplateRows = `repeat(${nextRows}, var(--card-size))`;
        grid.dataset.gridRows = String(nextRows);
      }
      if (typeof window.computePagination === 'function') window.computePagination();
      if (typeof window.renderCurrentPage === 'function') window.renderCurrentPage();
    }
    } finally {
      syncInProgress = false;
    }
  }

  let resizeTimer = null;
  function scheduleSync() {
    if (resizeTimer) clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      resizeTimer = null;
      syncDeckChatLayout();
    }, 50);
  }

  window.vdSyncDeckChatLayout = syncDeckChatLayout;
  window.vdScheduleDeckChatSync = scheduleSync;
  window.vdGetDeckVerticalBudget = getDeckVerticalBudget;
  window.vdGridBottomOverlapPx = gridBottomOverlapPx;

  window.addEventListener('resize', scheduleSync);
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => scheduleSync());
  } else {
    scheduleSync();
  }
})();