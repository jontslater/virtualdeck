(function (root) {
  function escapeHtml(s) {
    return String(s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  }

  function renderReminderHtml(payload) {
    if (!payload) return '';
    const badge = '<span class="popout-feed-reminder-badge">Streamer only</span>';
    if (payload.mode === 'talking_points') {
      const skip = payload.canSkip
        ? ` <button type="button" class="streamer-reminder-skip" data-reminder-id="${escapeHtml(payload.id || '')}">Next fact</button>`
        : '';
      return `${badge} <strong class="streamer-reminder-dyk">Did you know…?</strong> <span class="streamer-reminder-body">${escapeHtml(payload.body || '')}</span>${skip}`;
    }
    return `${badge} ${escapeHtml(payload.body || payload.text || 'Remember to talk!')}`;
  }

  function bindSkipButtons(container, onSkip) {
    if (!container || typeof onSkip !== 'function') return;
    container.querySelectorAll('.streamer-reminder-skip').forEach((btn) => {
      btn.onclick = (e) => {
        e.preventDefault();
        e.stopPropagation();
        void onSkip(btn.getAttribute('data-reminder-id'));
      };
    });
  }

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = { escapeHtml, renderReminderHtml, bindSkipButtons };
  }
  if (root) root.vdStreamerReminderDisplay = { escapeHtml, renderReminderHtml, bindSkipButtons };
})(typeof window !== 'undefined' ? window : null);