/**
 * Keep the Twitch chat panel docked beside the deck: match chat height to the
 * visible grid page and reserve horizontal space so the grid never overlaps chat.
 */
(function () {
  function readPxVar(name, fallback) {
    const raw = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
    const n = parseFloat(raw);
    return Number.isFinite(n) ? n : fallback;
  }

  function measureGridPixels(cols, rows) {
    const card = readPxVar('--card-size', 110);
    const gap = readPxVar('--card-gap', 16);
    const c = Math.max(1, cols);
    const r = Math.max(1, rows);
    return {
      width: c * card + (c - 1) * gap,
      height: r * card + (r - 1) * gap,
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

  function syncDeckChatLayout() {
    const grid = document.getElementById('sound-grid');
    const chat = document.getElementById('twitch-chat-container');
    if (!grid || !chat || chat.classList.contains('hidden')) return;

    const { cols, rows } = activeGridDimensions();
    const px = measureGridPixels(cols, rows);

    grid.style.flex = '0 0 auto';
    grid.style.width = `${px.width}px`;
    grid.style.maxWidth = `min(${px.width}px, 100%)`;
    grid.style.minHeight = `${px.height}px`;

    if (!chat.classList.contains('collapsed')) {
      const headerH = 40;
      chat.style.height = `${Math.max(px.height, 300)}px`;
      chat.style.minHeight = `${Math.max(px.height, 300)}px`;
      const messages = document.getElementById('twitch-chat-messages');
      if (messages) {
        messages.style.maxHeight = `${Math.max(px.height - headerH, 200)}px`;
      }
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

  window.addEventListener('resize', scheduleSync);
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => scheduleSync());
  } else {
    scheduleSync();
  }
})();