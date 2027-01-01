/**
 * Stream Promises Recap: menu toggle, toolbar indicator, carryover banner, settings.
 */
(function () {
  const CARRY_BANNER_ID = 'promises-recap-carry-banner';

  function syncMenuToggle(enabled) {
    const on = !!enabled;
    const menuToggle = document.getElementById('menu-stream-promises-recap-toggle');
    if (menuToggle) {
      menuToggle.setAttribute('aria-pressed', on ? 'true' : 'false');
      menuToggle.textContent = on ? 'On' : 'Off';
    }
    const ind = document.getElementById('promises-recap-toolbar-indicator');
    if (ind) {
      ind.hidden = !on;
      ind.setAttribute('aria-hidden', on ? 'false' : 'true');
    }
  }

  function syncListeningState(state) {
    const ind = document.getElementById('promises-recap-toolbar-indicator');
    if (!ind || ind.hidden) return;
    const label = ind.querySelector('.promises-recap-indicator-label');
    const listening = state?.listening;
    if (label) {
      label.textContent = listening ? 'Listening for promises' : 'Promises recap paused';
    }
    ind.classList.toggle('promises-recap-indicator--active', !!listening);
    const pauseBtn = document.getElementById('promises-recap-pause-btn');
    const muteBtn = document.getElementById('promises-recap-mute-btn');
    if (pauseBtn) pauseBtn.textContent = state?.paused ? 'Resume' : 'Pause';
    if (muteBtn) muteBtn.setAttribute('aria-pressed', state?.muted ? 'true' : 'false');
  }

  async function setEnabled(enabled) {
    const api = window.electronAPI;
    if (!api?.promisesRecapSetConfig) return;
    await api.promisesRecapSetConfig({ enabled: !!enabled });
    syncMenuToggle(!!enabled);
  }

  function ensureCarryBanner() {
    let el = document.getElementById(CARRY_BANNER_ID);
    if (el) return el;
    const chatContainer = document.getElementById('twitch-chat-container');
    if (!chatContainer) return null;
    el = document.createElement('div');
    el.id = CARRY_BANNER_ID;
    el.className = 'streamer-reminder-dashboard hidden';
    el.setAttribute('aria-live', 'polite');
    const header = chatContainer.querySelector('.chat-header');
    if (header && header.nextSibling) chatContainer.insertBefore(el, header.nextSibling);
    else chatContainer.prepend(el);
    return el;
  }

  function showCarryover(payload) {
    const banner = ensureCarryBanner();
    if (!banner || !payload?.items?.length) return;
    banner.classList.remove('hidden');
    const lines = payload.items
      .slice(0, 5)
      .map((it) => `• ${escapeHtml(it.item)}`)
      .join('<br>');
    banner.innerHTML = `<strong>Promises from last stream</strong> (only you see this)<br>${lines}`;
  }

  function escapeHtml(s) {
    return String(s || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  }

  function openSettings() {
    if (typeof window.closeAllAppMenus === 'function') window.closeAllAppMenus();
    if (typeof openPreferencesModal !== 'function') return;
    openPreferencesModal();
    setTimeout(() => {
      document.getElementById('promises-recap-preferences-section')?.scrollIntoView({ behavior: 'smooth' });
    }, 200);
  }

  function bindToggles() {
    const menuToggle = document.getElementById('menu-stream-promises-recap-toggle');
    menuToggle?.addEventListener('click', (e) => {
      e.stopPropagation();
      const next = menuToggle.getAttribute('aria-pressed') !== 'true';
      void setEnabled(next);
    });
    document.getElementById('menu-tools-promises-recap')?.addEventListener('click', (e) => {
      e.stopPropagation();
      openSettings();
    });
    document.getElementById('menu-tools-promises-recap-build')?.addEventListener('click', (e) => {
      e.stopPropagation();
      void window.electronAPI?.promisesRecapBuildNow?.();
    });
    document.getElementById('promises-recap-pause-btn')?.addEventListener('click', () => {
      const api = window.electronAPI;
      if (!api?.promisesRecapGetConfig) return;
      void api.promisesRecapGetConfig().then((cfg) =>
        api.promisesRecapSetConfig({ paused: !cfg.paused }),
      );
    });
    document.getElementById('promises-recap-mute-btn')?.addEventListener('click', () => {
      const api = window.electronAPI;
      if (!api?.promisesRecapGetConfig) return;
      void api.promisesRecapGetConfig().then((cfg) =>
        api.promisesRecapSetConfig({ muted: !cfg.muted }),
      );
    });
    document.getElementById('promises-recap-open-history')?.addEventListener('click', () => {
      void window.electronAPI?.promisesRecapOpenLatest?.();
    });
  }

  async function refreshConfig() {
    const api = window.electronAPI;
    if (!api?.promisesRecapGetConfig) return;
    try {
      const cfg = await api.promisesRecapGetConfig();
      syncMenuToggle(cfg.enabled);
      document.getElementById('promises-recap-enabled') &&
        (document.getElementById('promises-recap-enabled').checked = !!cfg.enabled);
      const modelSel = document.getElementById('promises-recap-model-size');
      if (modelSel && cfg.modelSize) modelSel.value = cfg.modelSize;
      const retSel = document.getElementById('promises-recap-retention');
      if (retSel && cfg.retention) retSel.value = cfg.retention;
      const cost = document.getElementById('promises-recap-cost-hint');
      if (cost && cfg.costHint) cost.textContent = cfg.costHint;
    } catch {
      /* ignore */
    }
  }

  function bindPreferences() {
    document.getElementById('promises-recap-save-prefs')?.addEventListener('click', async () => {
      const api = window.electronAPI;
      if (!api?.promisesRecapSetConfig) return;
      const enabled = document.getElementById('promises-recap-enabled')?.checked;
      const modelSize = document.getElementById('promises-recap-model-size')?.value;
      const retention = document.getElementById('promises-recap-retention')?.value;
      await api.promisesRecapSetConfig({ enabled, modelSize, retention });
      syncMenuToggle(!!enabled);
      const st = document.getElementById('promises-recap-save-status');
      if (st) st.textContent = 'Saved.';
    });
  }

  function init() {
    bindToggles();
    bindPreferences();
    void refreshConfig();
    const api = window.electronAPI;
    api?.onPromisesRecapState?.((s) => syncListeningState(s));
    api?.onPromisesRecapCarryover?.((p) => showCarryover(p));
    api?.onPromisesRecapReady?.(() => {
      void api.promisesRecapOpenLatest?.();
    });
    api?.onPromisesRecapError?.((p) => {
      if (!p?.message) return;
      const cost = document.getElementById('promises-recap-save-status');
      if (cost) cost.textContent = p.message;
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();