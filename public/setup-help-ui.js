// public/setup-help-ui.js — contextual Need help? links + Discord webhook test
(function () {
  const CATALOG_URL = './data/setup-guides.json';

  async function loadCatalog() {
    const res = await fetch(CATALOG_URL);
    if (!res.ok) throw new Error(`Failed to load setup guides (${res.status})`);
    return res.json();
  }

  function sectionHasHelpLink(section, guideId) {
    if (!section) return false;
    return !!section.querySelector(`[data-help-guide="${guideId}"]`);
  }

  function injectNeedHelpAnchors(catalog) {
    const links = window.VDHelpLinks;
    if (!links || !catalog || !Array.isArray(catalog.guides)) return;

    for (const guide of catalog.guides) {
      const guideId = guide.id;
      if (!guideId) continue;

      for (const fieldId of guide.anchorFieldIds || []) {
        const label = document.querySelector(`label[for="${fieldId}"]`);
        const field = document.getElementById(fieldId);
        const anchorHost = label || field;
        if (!anchorHost) continue;
        const section =
          anchorHost.closest('.preference-item, .overlay-url-display, .overlay-section, .preference-label-row') ||
          anchorHost.parentElement;
        if (sectionHasHelpLink(section, guideId)) continue;

        const wrap = document.createElement('span');
        wrap.className = 'vd-need-help-anchor';
        wrap.appendChild(links.createNeedHelpLink(guideId));
        if (label) {
          label.insertAdjacentElement('afterend', wrap);
        } else if (field && field.parentElement) {
          field.parentElement.insertBefore(wrap, field);
        }
      }

      for (const btnId of guide.anchorButtonIds || []) {
        const hostBtn = document.getElementById(btnId);
        if (!hostBtn) continue;
        const section = hostBtn.closest('.preference-item, .menu-dropdown-item, .overlay-section') || hostBtn.parentElement;
        if (sectionHasHelpLink(section, guideId)) continue;
        const wrap = document.createElement('span');
        wrap.className = 'vd-need-help-anchor-inline';
        wrap.appendChild(links.createNeedHelpLink(guideId));
        hostBtn.insertAdjacentElement('afterend', wrap);
      }
    }
  }

  async function runDiscordWebhookTest(webhookUrl, username) {
    if (window.electronAPI && typeof window.electronAPI.testDiscordWebhook === 'function') {
      return window.electronAPI.testDiscordWebhook({ webhookUrl, username });
    }
    return { success: false, error: 'Webhook test is only available in the VirtualDeck desktop app.' };
  }

  function showWebhookTestStatus(message, kind) {
    const el = document.getElementById('discord-webhook-test-status');
    if (!el) return;
    el.textContent = message || '';
    el.className = 'vd-webhook-test-status' + (kind ? ` vd-webhook-test-status--${kind}` : '');
  }

  async function runDiscordWebhookTestClick() {
    const webhookInput = document.getElementById('discord-webhook-url');
    const usernameInput = document.getElementById('discord-username');
    const url = webhookInput ? webhookInput.value.trim() : '';
    const username = usernameInput ? usernameInput.value.trim() : 'VirtualDeck';
    showWebhookTestStatus('Sending test message…', '');
    const result = await runDiscordWebhookTest(url, username);
    if (result && result.success) {
      showWebhookTestStatus(result.message || 'Sent!', 'success');
      if (window.notificationManager) {
        window.notificationManager.show(result.message || 'Discord test sent', 'success');
      }
    } else {
      const err = (result && result.error) || 'Test failed';
      showWebhookTestStatus(err, 'error');
      if (window.notificationManager) window.notificationManager.show(err, 'error');
    }
  }

  function wireDiscordTestButton() {
    const btn = document.getElementById('discord-webhook-test-btn');
    if (!btn) return;
    btn.addEventListener('click', () => {
      void runDiscordWebhookTestClick();
    });
  }

  function wireHelpMenu() {
    const guidesItem = document.getElementById('menu-help-guides');
    const helpDropdown = document.getElementById('menu-help-dropdown');
    const helpBtn = document.getElementById('menu-help-btn');
    if (!guidesItem || !window.VDHelpLinks) return;
    guidesItem.addEventListener('click', (e) => {
      e.stopPropagation();
      void window.VDHelpLinks.openHelpHome();
      if (helpDropdown) helpDropdown.classList.add('hidden');
      if (helpBtn) helpBtn.setAttribute('aria-expanded', 'false');
    });
  }

  async function init() {
    try {
      if (window.VDHelpLinks) window.VDHelpLinks.wireNeedHelpElements(document);
      const catalog = await loadCatalog();
      injectNeedHelpAnchors(catalog);
    } catch (err) {
      console.warn('[SetupHelp] Failed to load guide anchors', err);
    }
    wireHelpMenu();
    wireDiscordTestButton();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => void init());
  } else {
    void init();
  }
})();