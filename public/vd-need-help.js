/**
 * Open VirtualDeck help pages in the system browser (merge-friendly with PR #139 setup guides).
 */
(function () {
  function openHelpUrl(url) {
    const target = String(url || '').trim();
    if (!target) return;
    if (window.electronAPI && typeof window.electronAPI.openExternalUrl === 'function') {
      window.electronAPI.openExternalUrl(target).catch((err) => {
        console.warn('[Need help] openExternalUrl failed', err);
        window.open(target, '_blank', 'noopener,noreferrer');
      });
      return;
    }
    window.open(target, '_blank', 'noopener,noreferrer');
  }

  function bindNeedHelpLink(elementId, url) {
    const el = document.getElementById(elementId);
    if (!el) return;
    el.addEventListener('click', (e) => {
      e.preventDefault();
      openHelpUrl(url);
    });
  }

  document.addEventListener('DOMContentLoaded', () => {
    bindNeedHelpLink('ai-llm-need-help-link', 'https://virtualdeck.app/help/ai-api-key');
    bindNeedHelpLink('subathon-need-help-link', 'https://virtualdeck.app/help/subathon-timer');
    bindNeedHelpLink('subathon-ai-api-key-help-link', 'https://virtualdeck.app/help/ai-api-key');
  });

  window.vdNeedHelp = { openHelpUrl, bindNeedHelpLink };
})();