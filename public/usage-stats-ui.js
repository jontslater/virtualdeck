/**
 * Preferences toggle + one-time privacy notice for anonymous usage stats.
 */
(function () {
  const NOTICE_DELAY_MS = 6000;
  const NOTICE_DURATION_MS = 14000;
  const NOTICE_TEXT =
    'VirtualDeck shares anonymous usage stats once per day (random install id, app version, platform, first-run day, and whether Pro is active). No Twitch names or deck content. Change this anytime in Preferences.';

  function $(id) {
    return document.getElementById(id);
  }

  function api(method) {
    return window.electronAPI && typeof window.electronAPI[method] === 'function'
      ? window.electronAPI[method].bind(window.electronAPI)
      : null;
  }

  async function loadToggle() {
    const get = api('usageStatsGetState');
    const checkbox = $('usage-stats-enabled-checkbox');
    if (!get || !checkbox) return;
    try {
      const res = await get();
      const enabled = !res || res.enabled !== false;
      checkbox.checked = enabled;
    } catch (_) {
      checkbox.checked = true;
    }
  }

  async function onToggleChange() {
    const checkbox = $('usage-stats-enabled-checkbox');
    const set = api('usageStatsSetEnabled');
    if (!checkbox || !set) return;
    try {
      await set(checkbox.checked);
    } catch (err) {
      console.warn('[UsageStats] Failed to update preference', err);
    }
  }

  function openPreferencesFromNotice(event) {
    if (event) event.preventDefault();
    if (typeof openPreferencesModal === 'function') {
      openPreferencesModal();
      const section = $('preferences-privacy-section');
      if (section && typeof section.scrollIntoView === 'function') {
        section.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      }
    }
  }

  async function maybeShowPrivacyNotice() {
    const get = api('usageStatsGetState');
    const ack = api('usageStatsAckPrivacyNotice');
    if (!get) return;
    let res;
    try {
      res = await get();
    } catch (_) {
      return;
    }
    if (!res || res.privacyNoticeShown) return;

    const show = () => {
      const message =
        NOTICE_TEXT +
        ' <a href="#" class="usage-stats-prefs-link">Open Preferences</a>';
      if (window.notificationManager && typeof window.notificationManager.show === 'function') {
        const id = window.notificationManager.show(message, 'info', NOTICE_DURATION_MS);
        const note = document.querySelector(`.notification[data-id="${id}"]`);
        const link = note && note.querySelector('.usage-stats-prefs-link');
        if (link) {
          link.addEventListener('click', openPreferencesFromNotice);
        }
      }
      if (ack) {
        ack().catch(() => {});
      }
    };

    setTimeout(show, NOTICE_DELAY_MS);
  }

  function wire() {
    const checkbox = $('usage-stats-enabled-checkbox');
    if (checkbox) {
      checkbox.addEventListener('change', onToggleChange);
    }
    void loadToggle();
    maybeShowPrivacyNotice();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', wire);
  } else {
    wire();
  }

  window.__vdUsageStatsUi = { loadToggle, NOTICE_TEXT };
})();
