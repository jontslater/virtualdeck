/**
 * Dashboard streamer-only reminders (never sent to Twitch chat).
 */
(function () {
  const BANNER_ID = 'streamer-reminder-dashboard-banner';

  function ensureBanner() {
    let el = document.getElementById(BANNER_ID);
    if (el) return el;
    const chatContainer = document.getElementById('twitch-chat-container');
    if (!chatContainer) return null;
    el = document.createElement('div');
    el.id = BANNER_ID;
    el.className = 'streamer-reminder-dashboard hidden';
    el.setAttribute('aria-live', 'polite');
    const header = chatContainer.querySelector('.chat-header');
    if (header && header.nextSibling) {
      chatContainer.insertBefore(el, header.nextSibling);
    } else {
      chatContainer.prepend(el);
    }
    return el;
  }

  function skipFact() {
    if (window.electronAPI && window.electronAPI.talkingPointsSkip) {
      return window.electronAPI.talkingPointsSkip();
    }
    return Promise.resolve();
  }

  function showPayload(payload) {
    const banner = ensureBanner();
    if (!banner || !window.vdStreamerReminderDisplay) return;
    banner.classList.remove('hidden');
    banner.innerHTML = window.vdStreamerReminderDisplay.renderReminderHtml(payload);
    window.vdStreamerReminderDisplay.bindSkipButtons(banner, () => skipFact());
  }

  function init() {
    if (!window.electronAPI || !window.electronAPI.onStreamerReminder) return;
    window.electronAPI.onStreamerReminder((payload) => {
      if (payload) showPayload(payload);
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();