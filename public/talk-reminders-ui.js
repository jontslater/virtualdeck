/**
 * Talk reminders: toolbar toggle + shared entry to Customize: Reminders.
 */
(function () {
  const REMINDERS_ID = 'reminders';

  function openTalkRemindersSettings() {
    if (typeof window.closeAllAppMenus === 'function') window.closeAllAppMenus();
    if (typeof openPreferencesModal !== 'function') return;
    openPreferencesModal();
    setTimeout(() => {
      document.getElementById('popouts-manager-section')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      if (window.vdPopoutsManager?.refreshWhenPreferencesOpen) {
        void window.vdPopoutsManager.refreshWhenPreferencesOpen();
      }
      if (window.vdPopoutsManager?.openCustomize) {
        window.vdPopoutsManager.openCustomize(REMINDERS_ID);
      }
    }, 200);
  }

  function remindersEnabledFromConfig(cfg) {
    const entry = (cfg?.entries || []).find((e) => e.id === REMINDERS_ID);
    return !!entry?.enabled;
  }

  function syncToolbarToggle(enabled) {
    const on = !!enabled;
    const btn = document.getElementById('talk-reminders-toolbar-toggle');
    if (btn) {
      btn.setAttribute('aria-pressed', on ? 'true' : 'false');
      btn.classList.toggle('talk-reminders-toolbar-btn--on', on);
      btn.title = on
        ? 'Talk reminders are on — click to turn off'
        : 'Talk reminders are off — click to turn on';
    }
    const menuToggle = document.getElementById('menu-stream-talk-reminders-toggle');
    if (menuToggle) {
      menuToggle.setAttribute('aria-pressed', on ? 'true' : 'false');
      menuToggle.textContent = on ? 'On' : 'Off';
      menuToggle.title = on
        ? 'Talk reminders are on — click to turn off'
        : 'Talk reminders are off — click to turn on';
    }
  }

  async function setTalkRemindersEnabled(enabled) {
    const api = window.electronAPI;
    if (!api?.popoutsGetConfig || !api?.popoutsSaveConfig) return false;
    const cfg = await api.popoutsGetConfig();
    if (!cfg?.entries) return false;
    const next = {
      ...cfg,
      entries: cfg.entries.map((e) => (e.id === REMINDERS_ID ? { ...e, enabled: !!enabled } : e)),
    };
    await api.popoutsSaveConfig(next);
    syncToolbarToggle(!!enabled);
    if (window.vdPopoutsManager?.loadConfig) {
      await window.vdPopoutsManager.loadConfig();
    }
    return true;
  }

  async function refreshToolbarFromConfig() {
    const api = window.electronAPI;
    if (!api?.popoutsGetConfig) return;
    try {
      const cfg = await api.popoutsGetConfig();
      syncToolbarToggle(remindersEnabledFromConfig(cfg));
    } catch {
      /* ignore */
    }
  }

  function bindMenuItem(id) {
    const el = document.getElementById(id);
    if (!el) return;
    el.addEventListener('click', (e) => {
      e.stopPropagation();
      openTalkRemindersSettings();
    });
  }

  function bindOnOffToggle(id) {
    const toggle = document.getElementById(id);
    if (!toggle) return;
    toggle.addEventListener('click', (e) => {
      e.stopPropagation();
      const next = toggle.getAttribute('aria-pressed') !== 'true';
      void setTalkRemindersEnabled(next);
    });
  }

  function init() {
    bindMenuItem('menu-tools-talk-reminders');
    bindMenuItem('menu-tools-talk-prompts');
    bindOnOffToggle('talk-reminders-toolbar-toggle');
    bindOnOffToggle('menu-stream-talk-reminders-toggle');
    void refreshToolbarFromConfig();
  }

  window.vdTalkReminders = {
    openSettings: openTalkRemindersSettings,
    setEnabled: setTalkRemindersEnabled,
    refreshToolbarFromConfig,
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();