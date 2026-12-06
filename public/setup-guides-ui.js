// public/setup-guides-ui.js — in-app setup guides from public/data/setup-guides.json
(function () {
  const CATALOG_URL = './data/setup-guides.json';
  let catalog = null;
  let loadPromise = null;

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  async function loadCatalog() {
    if (catalog) return catalog;
    if (loadPromise) return loadPromise;
    loadPromise = fetch(CATALOG_URL)
      .then((res) => {
        if (!res.ok) throw new Error(`Failed to load setup guides (${res.status})`);
        return res.json();
      })
      .then((data) => {
        catalog = data;
        return catalog;
      });
    return loadPromise;
  }

  function getGuide(id) {
    if (!catalog || !id) return null;
    return (catalog.guides || []).find((g) => g.id === id) || null;
  }

  function sortedGuides() {
    if (!catalog) return [];
    return [...(catalog.guides || [])].sort((a, b) => {
      const c = String(a.category || '').localeCompare(String(b.category || ''));
      if (c !== 0) return c;
      return String(a.title).localeCompare(String(b.title));
    });
  }

  function setModalHotkeysDisabled(disabled) {
    if (!window.electronAPI) return;
    if (disabled && window.electronAPI.disableHotkeys) window.electronAPI.disableHotkeys();
    if (!disabled && window.electronAPI.enableHotkeys) window.electronAPI.enableHotkeys();
  }

  function openGuideModal(id) {
    const modal = document.getElementById('setup-guide-modal');
    const body = document.getElementById('setup-guide-body');
    const titleEl = document.getElementById('setup-guide-title');
    if (!modal || !body || !titleEl) return;

    const guide = getGuide(id);
    if (!guide) return;

    titleEl.textContent = guide.title;
  body.innerHTML = renderGuideHtml(guide);

    const testBtn = document.getElementById('setup-guide-test-btn');
    if (testBtn) {
      const showTest = guide.testAction === 'discord-webhook';
      testBtn.style.display = showTest ? '' : 'none';
      testBtn.onclick = showTest
        ? () => runDiscordWebhookTestFromGuide(['setup-guide-test-status', 'discord-webhook-test-status'])
        : null;
    }

    modal.classList.remove('hidden');
    modal.dataset.guideId = guide.id;
    setModalHotkeysDisabled(true);
  }

  function closeGuideModal() {
    const modal = document.getElementById('setup-guide-modal');
    if (!modal) return;
    modal.classList.add('hidden');
    delete modal.dataset.guideId;
    setModalHotkeysDisabled(false);
  }

  function renderGuideHtml(guide) {
    let html = '';
    if (guide.summary) {
      html += `<p class="setup-guide-summary">${escapeHtml(guide.summary)}</p>`;
    }
    html += '<ol class="setup-guide-steps">';
    for (const step of guide.steps || []) {
      html += `<li>${escapeHtml(step.text)}</li>`;
    }
    html += '</ol>';

    if (Array.isArray(guide.notes) && guide.notes.length) {
      html += '<div class="setup-guide-notes"><strong>Good to know</strong><ul>';
      for (const note of guide.notes) {
        html += `<li>${escapeHtml(note)}</li>`;
      }
      html += '</ul></div>';
    }

    if (Array.isArray(guide.images)) {
      for (const img of guide.images) {
        const src = img.src && !img.src.startsWith('http') ? `./${img.src.replace(/^\.\//, '')}` : img.src;
        html += `<figure class="setup-guide-figure">`;
        html += `<img src="${escapeHtml(src)}" alt="${escapeHtml(img.alt || '')}" loading="lazy" />`;
        if (img.caption) html += `<figcaption>${escapeHtml(img.caption)}</figcaption>`;
        html += '</figure>';
      }
    }

    return html;
  }

  function openGuidesListModal() {
    const modal = document.getElementById('setup-guides-list-modal');
    const listEl = document.getElementById('setup-guides-list');
    if (!modal || !listEl) return;

    const byCategory = new Map();
    for (const g of sortedGuides()) {
      const cat = g.category || 'Other';
      if (!byCategory.has(cat)) byCategory.set(cat, []);
      byCategory.get(cat).push(g);
    }

    let html = '';
    for (const [category, items] of byCategory) {
      html += `<section class="setup-guides-list-category"><h3>${escapeHtml(category)}</h3><ul>`;
      for (const g of items) {
        html += `<li><button type="button" class="setup-guides-list-link" data-guide-id="${escapeHtml(g.id)}">${escapeHtml(g.title)}</button>`;
        if (g.summary) {
          html += `<span class="setup-guides-list-summary">${escapeHtml(g.summary)}</span>`;
        }
        html += '</li>';
      }
      html += '</ul></section>';
    }
    listEl.innerHTML = html;

    listEl.querySelectorAll('.setup-guides-list-link').forEach((btn) => {
      btn.addEventListener('click', () => {
        closeGuidesListModal();
        openGuideModal(btn.getAttribute('data-guide-id'));
      });
    });

    modal.classList.remove('hidden');
    setModalHotkeysDisabled(true);
  }

  function closeGuidesListModal() {
    const modal = document.getElementById('setup-guides-list-modal');
    if (!modal) return;
    modal.classList.add('hidden');
    setModalHotkeysDisabled(false);
  }

  function createGuideLink(guideId, label) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'vd-setup-guide-link';
    btn.setAttribute('data-guide-id', guideId);
    btn.textContent = label || 'How do I get this?';
    btn.title = 'Open setup guide';
    btn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      void loadCatalog().then(() => openGuideModal(guideId));
    });
    return btn;
  }

  function createGuideIconButton(guideId, title) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'vd-setup-guide-icon-btn help-btn';
    btn.setAttribute('data-guide-id', guideId);
    btn.textContent = '?';
    btn.title = title || 'Open setup guide';
    btn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      void loadCatalog().then(() => openGuideModal(guideId));
    });
    return btn;
  }

  function sectionHasGuideLink(section, guideId) {
    if (!section) return false;
    return !!section.querySelector(
      `[data-guide-id="${guideId}"], [data-open-guide="${guideId}"]`,
    );
  }

  function injectAnchorLinks() {
    if (!catalog) return;
    for (const guide of catalog.guides || []) {
      const fieldIds = guide.anchorFieldIds || [];
      for (const fieldId of fieldIds) {
        const label = document.querySelector(`label[for="${fieldId}"]`);
        const field = document.getElementById(fieldId);
        const anchorHost = label || field;
        if (!anchorHost || anchorHost.closest('.vd-setup-guide-anchor')) continue;
        const section =
          anchorHost.closest('.preference-item, .overlay-url-display, .overlay-section, .preference-label-row') ||
          anchorHost.parentElement;
        if (sectionHasGuideLink(section, guide.id)) continue;
        const wrap = document.createElement('span');
        wrap.className = 'vd-setup-guide-anchor';
        wrap.appendChild(createGuideLink(guide.id, 'How do I get this?'));
        if (label && label.parentElement) {
          label.insertAdjacentElement('afterend', wrap);
        } else if (field && field.parentElement) {
          field.parentElement.insertBefore(wrap, field);
        }
      }

      for (const btnId of guide.anchorButtonIds || []) {
        const hostBtn = document.getElementById(btnId);
        if (!hostBtn || hostBtn.closest('.vd-setup-guide-anchor-inline')) continue;
        const section = hostBtn.closest('.preference-item, .menu-dropdown-item, .overlay-section') || hostBtn.parentElement;
        if (sectionHasGuideLink(section, guide.id)) continue;
        const wrap = document.createElement('span');
        wrap.className = 'vd-setup-guide-anchor-inline';
        wrap.appendChild(createGuideIconButton(guide.id, guide.title));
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

  function showTestStatus(message, kind, elementIds) {
    const ids = elementIds || ['setup-guide-test-status', 'discord-webhook-test-status'];
    for (const id of ids) {
      const el = document.getElementById(id);
      if (!el) continue;
      el.textContent = message || '';
      el.className = 'setup-guide-test-status' + (kind ? ` setup-guide-test-status--${kind}` : '');
    }
  }

  async function runDiscordWebhookTestFromGuide(statusElementIds) {
    const webhookInput = document.getElementById('discord-webhook-url');
    const usernameInput = document.getElementById('discord-username');
    const url = webhookInput ? webhookInput.value.trim() : '';
    const username = usernameInput ? usernameInput.value.trim() : 'VirtualDeck';
    showTestStatus('Sending test message…', '', statusElementIds);
    const result = await runDiscordWebhookTest(url, username);
    if (result && result.success) {
      showTestStatus(result.message || 'Sent!', 'success', statusElementIds);
      if (window.notificationManager) window.notificationManager.show(result.message || 'Discord test sent', 'success');
    } else {
      const err = (result && result.error) || 'Test failed';
      showTestStatus(err, 'error', statusElementIds);
      if (window.notificationManager) window.notificationManager.show(err, 'error');
    }
  }

  function wireDiscordTestButton() {
    const btn = document.getElementById('discord-webhook-test-btn');
    if (!btn) return;
    btn.addEventListener('click', () => {
      void runDiscordWebhookTestFromGuide(['discord-webhook-test-status', 'setup-guide-test-status']);
    });
  }

  function wireModals() {
    const closeGuide = document.getElementById('setup-guide-close');
    if (closeGuide) closeGuide.addEventListener('click', closeGuideModal);

    const guideModal = document.getElementById('setup-guide-modal');
    if (guideModal) {
      guideModal.addEventListener('click', (e) => {
        if (e.target === guideModal) closeGuideModal();
      });
    }

    const closeList = document.getElementById('setup-guides-list-close');
    if (closeList) closeList.addEventListener('click', closeGuidesListModal);

    const listModal = document.getElementById('setup-guides-list-modal');
    if (listModal) {
      listModal.addEventListener('click', (e) => {
        if (e.target === listModal) closeGuidesListModal();
      });
    }

    document.querySelectorAll('[data-open-guide]').forEach((el) => {
      el.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        const id = el.getAttribute('data-open-guide');
        void loadCatalog().then(() => openGuideModal(id));
      });
    });
  }

  function wireHelpMenu() {
    const guidesItem = document.getElementById('menu-help-guides');
    const helpDropdown = document.getElementById('menu-help-dropdown');
    const helpBtn = document.getElementById('menu-help-btn');
    if (guidesItem) {
      guidesItem.addEventListener('click', (e) => {
        e.stopPropagation();
        void loadCatalog().then(() => openGuidesListModal());
        if (helpDropdown) helpDropdown.classList.add('hidden');
        if (helpBtn) helpBtn.setAttribute('aria-expanded', 'false');
      });
    }
  }

  async function initSetupGuidesUI() {
    try {
      await loadCatalog();
      injectAnchorLinks();
    } catch (err) {
      console.warn('[SetupGuides] Failed to load catalog', err);
    }
    wireModals();
    wireHelpMenu();
    wireDiscordTestButton();
  }

  window.closeSetupGuideModal = closeGuideModal;
  window.closeSetupGuidesListModal = closeGuidesListModal;

  window.VDSetupGuides = {
    loadCatalog,
    openGuide: (id) => loadCatalog().then(() => openGuideModal(id)),
    openGuidesList: () => loadCatalog().then(() => openGuidesListModal()),
    closeGuide: closeGuideModal,
    closeGuidesList: closeGuidesListModal,
    getCatalog: () => catalog,
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => void initSetupGuidesUI());
  } else {
    void initSetupGuidesUI();
  }
})();