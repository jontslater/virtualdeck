(function () {
  const L = () => window.vdDeckGridLayout;
  let currentLayout = { mode: 'auto', presetId: 'auto', rows: null, cols: null };

  function getLayout() {
    return L().normalizeDeckGridLayout(currentLayout);
  }

  function setLayout(raw, options = {}) {
    currentLayout = L().normalizeDeckGridLayout(raw);
    applyToGrid();
    updateOverflowMessage();
    if (options.persist !== false && window.profileManager?.scheduleAutoSave) {
      window.profileManager.scheduleAutoSave();
    }
    if (typeof window.computePagination === 'function') {
      window.computePagination();
    }
    if (typeof window.renderCurrentPage === 'function') {
      window.renderCurrentPage();
    }
    if (options.persist !== false && typeof window.saveButtonOrder === 'function') {
      window.saveButtonOrder();
    }
  }

  function applyToGrid() {
    const grid = document.getElementById('sound-grid');
    if (!grid) return;
    const n = getLayout();
    grid.classList.toggle('deck-grid-fixed', L().isFixedDeckGrid(n));
    if (L().isFixedDeckGrid(n)) {
      grid.style.setProperty('--deck-grid-cols', String(n.cols));
      grid.style.gridTemplateColumns = `repeat(${n.cols}, var(--card-size))`;
      grid.style.gridTemplateRows = `repeat(${n.rows}, minmax(var(--card-size), auto))`;
      grid.dataset.gridRows = String(n.rows);
      grid.dataset.gridCols = String(n.cols);
    } else {
      grid.style.gridTemplateColumns = '';
      grid.style.gridTemplateRows = '';
      delete grid.dataset.gridRows;
      delete grid.dataset.gridCols;
    }
  }

  function countDeckButtons() {
    const grid = document.getElementById('sound-grid');
    if (!grid) return 0;
    return grid.querySelectorAll('.sound-card:not(#add-sound-card)').length;
  }

  function updateOverflowMessage() {
    const el = document.getElementById('deck-grid-overflow-message');
    if (!el) return;
    const info = L().describeDeckGridOverflow(countDeckButtons(), getLayout());
    if (info.message) {
      el.textContent = info.message;
      el.classList.remove('hidden');
    } else {
      el.textContent = '';
      el.classList.add('hidden');
    }
  }

  function loadFromProfile(uiSettings) {
    if (uiSettings && uiSettings.deckGridLayout) {
      currentLayout = L().normalizeDeckGridLayout(uiSettings.deckGridLayout);
    } else {
      currentLayout = { mode: 'auto', presetId: 'auto', rows: null, cols: null };
    }
    applyToGrid();
    updateOverflowMessage();
  }

  function readLayoutForSave() {
    const n = getLayout();
    if (n.mode === 'auto') {
      return { mode: 'auto', presetId: 'auto' };
    }
    if (n.mode === 'preset') {
      return { mode: 'preset', presetId: n.presetId, rows: n.rows, cols: n.cols };
    }
    return { mode: 'custom', presetId: 'custom', rows: n.rows, cols: n.cols };
  }

  function syncPreferencesForm() {
    const presetSelect = document.getElementById('deck-grid-preset');
    const customWrap = document.getElementById('deck-grid-custom-fields');
    const rowsInput = document.getElementById('deck-grid-rows');
    const colsInput = document.getElementById('deck-grid-cols');
    if (!presetSelect) return;

    const n = getLayout();
    if (n.mode === 'custom') {
      presetSelect.value = 'custom';
    } else if (n.mode === 'preset' && n.presetId) {
      presetSelect.value = n.presetId;
    } else {
      presetSelect.value = 'auto';
    }

    if (rowsInput) rowsInput.value = n.rows != null ? n.rows : L().GRID_MIN_ROWS;
    if (colsInput) colsInput.value = n.cols != null ? n.cols : 4;
    if (customWrap) {
      customWrap.classList.toggle('hidden', presetSelect.value !== 'custom');
    }
    updateOverflowMessage();
  }

  function readLayoutFromPreferencesForm() {
    const presetSelect = document.getElementById('deck-grid-preset');
    const rowsInput = document.getElementById('deck-grid-rows');
    const colsInput = document.getElementById('deck-grid-cols');
    const presetId = presetSelect ? presetSelect.value : 'auto';
    if (presetId === 'auto') {
      return { mode: 'auto', presetId: 'auto' };
    }
    if (presetId === 'custom') {
      return {
        mode: 'custom',
        presetId: 'custom',
        rows: rowsInput?.value,
        cols: colsInput?.value,
      };
    }
    return { mode: 'preset', presetId };
  }

  function initializeDeckGridPreferences() {
    const presetSelect = document.getElementById('deck-grid-preset');
    const applyBtn = document.getElementById('deck-grid-apply');
    const customWrap = document.getElementById('deck-grid-custom-fields');

    if (presetSelect && presetSelect.options.length <= 1) {
      Object.entries(L().DECK_GRID_PRESETS).forEach(([id, meta]) => {
        const opt = document.createElement('option');
        opt.value = id;
        opt.textContent = meta.label || id;
        presetSelect.appendChild(opt);
      });
    }

    if (presetSelect) {
      presetSelect.addEventListener('change', () => {
        if (customWrap) {
          customWrap.classList.toggle('hidden', presetSelect.value !== 'custom');
        }
        updateOverflowMessage();
      });
    }

    if (applyBtn) {
      applyBtn.addEventListener('click', () => {
        setLayout(readLayoutFromPreferencesForm());
        syncPreferencesForm();
        if (window.notificationManager) {
          window.notificationManager.show('Deck grid layout updated', 'success');
        }
      });
    }
  }

  window.vdDeckGrid = {
    getLayout,
    setLayout,
    loadFromProfile,
    readLayoutForSave,
    applyToGrid,
    updateOverflowMessage,
    syncPreferencesForm,
    initializeDeckGridPreferences,
    countDeckButtons,
  };
})();