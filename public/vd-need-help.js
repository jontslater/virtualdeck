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

  function bindNeedHelpGuide(elementId, guideId) {
    const el = document.getElementById(elementId);
    if (!el) return;
    if (!el.getAttribute('data-help-guide')) {
      el.setAttribute('data-help-guide', guideId);
    }
    el.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (window.VDHelpLinks && window.VDHelpLinks.openHelpGuide) {
        void window.VDHelpLinks.openHelpGuide(guideId);
        return;
      }
      openHelpUrl(`https://virtualdeck.app/help/${guideId}`);
    });
  }

  document.addEventListener('DOMContentLoaded', () => {
    bindNeedHelpGuide('ai-llm-need-help-link', 'raven-ai-keys');
    bindNeedHelpGuide('subathon-need-help-link', 'subathon-timer');
    bindNeedHelpGuide('subathon-ai-api-key-help-link', 'raven-ai-keys');
    bindNeedHelpGuide('se-widget-help-link', 'custom-goal-widget');
    if (window.VDHelpLinks && window.VDHelpLinks.wireNeedHelpElements) {
      window.VDHelpLinks.wireNeedHelpElements(document);
    }
  });

  window.vdNeedHelp = { openHelpUrl, bindNeedHelpLink };
})();