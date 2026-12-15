(function () {
  const L = () => window.vdDeckGridLayout;
  let currentLayout = L().normalizeDeckGridLayout({ mode: 'preset', presetId: '4x3' });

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
    syncPreferencesForm();
    if (typeof window.vdScheduleDeckChatSync === 'function') {
      window.vdScheduleDeckChatSync();
    }
  }

  function applyToGrid() {
    const grid = document.getElementById('sound-grid');
    if (!grid) return;
    const n = getLayout();
    grid.classList.toggle('deck-grid-fixed', L().isFixedDeckGrid(n));
    if (L().isFixedDeckGrid(n)) {
      const cap =
        typeof window.__vdViewportMaxRows === 'number' && window.__vdViewportMaxRows > 0
          ? Math.min(n.rows, window.__vdViewportMaxRows)
          : n.rows;
      grid.style.setProperty('--deck-grid-cols', String(n.cols));
      grid.style.gridTemplateColumns = `repeat(${n.cols}, var(--card-size))`;
      grid.style.gridTemplateRows = `repeat(${cap}, var(--card-size))`;
      grid.dataset.gridRows = String(cap);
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

  function migrateDeckGridLayout(uiSettings) {
    if (uiSettings && uiSettings.deckGridLayout) {
      return L().normalizeDeckGridLayout(uiSettings.deckGridLayout);
    }
    // Older profiles without grid settings: default to 4×3 so the deck fills width.
    return L().normalizeDeckGridLayout({ mode: 'preset', presetId: '4x3' });
  }

  function loadFromProfile(uiSettings) {
    currentLayout = migrateDeckGridLayout(uiSettings);
    applyToGrid();
    updateOverflowMessage();
    syncPreferencesForm();
    window.__vdProfileDeckGridLoaded = true;
    if (typeof window.vdScheduleDeckChatSync === 'function') {
      window.vdScheduleDeckChatSync();
    }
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
    const applyBtn = document.getElementById('deck-grid-apply'); // optional (toolbar applies on change)
    const customWrap = document.getElementById('deck-grid-custom-fields');

    if (presetSelect && presetSelect.options.length <= 1) {
      Object.entries(L().DECK_GRID_PRESETS).forEach(([id, meta]) => {
        const opt = document.createElement('option');
        opt.value = id;
        opt.textContent = meta.label || id;
        presetSelect.appendChild(opt);
      });
    }

    const onPresetChange = () => {
      if (customWrap) {
        customWrap.classList.toggle('hidden', presetSelect.value !== 'custom');
      }
      updateOverflowMessage();
      if (presetSelect && presetSelect.value !== 'custom') {
        setLayout(readLayoutFromPreferencesForm());
      }
    };

    if (presetSelect) {
      presetSelect.addEventListener('change', onPresetChange);
    }

    const onCustomDimChange = () => {
      if (presetSelect && presetSelect.value === 'custom') {
        setLayout(readLayoutFromPreferencesForm());
      }
    };
    const rowsInput = document.getElementById('deck-grid-rows');
    const colsInput = document.getElementById('deck-grid-cols');
    if (rowsInput) rowsInput.addEventListener('change', onCustomDimChange);
    if (colsInput) colsInput.addEventListener('change', onCustomDimChange);

    if (applyBtn) {
      applyBtn.addEventListener('click', () => {
        setLayout(readLayoutFromPreferencesForm());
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