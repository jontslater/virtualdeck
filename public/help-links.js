// public/help-links.js — open virtualdeck.app/help/{guide-id} in the system browser
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.VDHelpLinks = api;
})(typeof window !== 'undefined' ? window : null, function () {
  const HELP_INDEX_URL = 'https://virtualdeck.app/help';
  const GUIDE_ID_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

  function isValidGuideId(guideId) {
    return typeof guideId === 'string' && GUIDE_ID_RE.test(guideId.trim());
  }

  function helpGuideUrl(guideId) {
    const id = String(guideId || '').trim();
    if (!isValidGuideId(id)) {
      console.warn('[VDHelpLinks] Invalid guide id:', guideId);
      return HELP_INDEX_URL;
    }
    return `${HELP_INDEX_URL}/${id}`;
  }

  function helpIndexUrl() {
    return HELP_INDEX_URL;
  }

  async function openHelpUrl(url) {
    const target = String(url || '').trim();
    if (!target.startsWith('https://virtualdeck.app/help')) {
      console.warn('[VDHelpLinks] Refusing to open non-help URL:', target);
      return { success: false, error: 'Invalid help URL' };
    }
    if (window.electronAPI && typeof window.electronAPI.openExternalUrl === 'function') {
      return window.electronAPI.openExternalUrl(target);
    }
    window.open(target, '_blank', 'noopener,noreferrer');
    return { success: true };
  }

  async function openHelpGuide(guideId) {
    const id = String(guideId || '').trim();
    if (window.VDSetupGuidesViewer && typeof window.VDSetupGuidesViewer.openSetupGuide === 'function') {
      const opened = await window.VDSetupGuidesViewer.openSetupGuide(id);
      if (opened) return { success: true, inApp: true };
    }
    return openHelpUrl(helpGuideUrl(id));
  }

  async function openHelpHome() {
    if (window.VDSetupGuidesViewer && typeof window.VDSetupGuidesViewer.openSetupGuidesHome === 'function') {
      const opened = await window.VDSetupGuidesViewer.openSetupGuidesHome();
      if (opened) return { success: true, inApp: true };
    }
    return openHelpUrl(HELP_INDEX_URL);
  }

  /**
   * @param {string} guideId — stable slug matching virtualdeck.app/help/{guideId}
   * @param {{ label?: string, className?: string }} [options]
   * @returns {HTMLButtonElement}
   */
  function createNeedHelpLink(guideId, options) {
    const opts = options || {};
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = opts.className || 'vd-need-help-link';
    btn.textContent = opts.label || 'Need help?';
    btn.setAttribute('data-help-guide', String(guideId || '').trim());
    btn.title = 'Open in-app setup guide';
    btn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      void openHelpGuide(guideId);
    });
    return btn;
  }

  function wireNeedHelpElements(root) {
    const scope = root && root.querySelectorAll ? root : document;
    scope.querySelectorAll('[data-help-guide]').forEach((el) => {
      if (el.dataset.helpWired === '1') return;
      const guideId = el.getAttribute('data-help-guide');
      if (!guideId) return;
      el.dataset.helpWired = '1';
      el.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        void openHelpGuide(guideId);
      });
    });
  }

  return {
    HELP_INDEX_URL,
    isValidGuideId,
    helpGuideUrl,
    helpIndexUrl,
    openHelpUrl,
    openHelpGuide,
    openHelpHome,
    createNeedHelpLink,
    wireNeedHelpElements,
  };
});