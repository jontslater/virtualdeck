/**
 * In-app setup guide viewer (bundled public/data/setup-guides.json).
 */
(function () {
  const CATALOG_URL = './data/setup-guides.json';
  let catalogPromise = null;

  function $(id) {
    return document.getElementById(id);
  }

  function loadCatalog() {
    if (!catalogPromise) {
      catalogPromise = fetch(CATALOG_URL).then((res) => {
        if (!res.ok) throw new Error(`setup guides ${res.status}`);
        return res.json();
      });
    }
    return catalogPromise;
  }

  function findGuide(catalog, guideId) {
    const id = String(guideId || '').trim();
    return (catalog.guides || []).find((g) => g.id === id) || null;
  }

  function renderGuide(guide) {
    const title = $('setup-guides-modal-title');
    const body = $('setup-guides-modal-body');
    if (!body) return;
    if (title) title.textContent = guide.title || 'Setup guide';
    body.innerHTML = '';

    if (guide.summary) {
      const summary = document.createElement('p');
      summary.className = 'setup-guides-summary';
      summary.textContent = guide.summary;
      body.appendChild(summary);
    }

    const ol = document.createElement('ol');
    ol.className = 'setup-guides-steps';
    for (const step of guide.steps || []) {
      const li = document.createElement('li');
      li.textContent = step.text || '';
      ol.appendChild(li);
    }
    body.appendChild(ol);

    if (guide.notes && guide.notes.length) {
      const notes = document.createElement('ul');
      notes.className = 'setup-guides-notes';
      for (const note of guide.notes) {
        const li = document.createElement('li');
        li.textContent = note;
        notes.appendChild(li);
      }
      body.appendChild(notes);
    }

    for (const img of guide.images || []) {
      if (!img || !img.src) continue;
      // Skip known placeholder / empty screenshot stubs so guides never show a blank dark box.
      if (/placeholder|blur|empty/i.test(String(img.src)) || img.placeholder) continue;
      const figure = document.createElement('figure');
      figure.className = 'setup-guides-figure';
      const image = document.createElement('img');
      image.src = img.src.startsWith('data/') ? img.src : img.src.replace(/^\.\//, '');
      image.alt = img.alt || '';
      image.loading = 'lazy';
      image.addEventListener('error', () => {
        figure.remove();
      });
      figure.appendChild(image);
      if (img.caption) {
        const cap = document.createElement('figcaption');
        cap.textContent = img.caption;
        figure.appendChild(cap);
      }
      body.appendChild(figure);
    }
  }

  function ensureModalOnBody(modal) {
    if (modal && modal.parentElement !== document.body) {
      document.body.appendChild(modal);
    }
  }

  function closeSetupGuidesModal() {
    const modal = $('setup-guides-modal');
    if (modal) modal.classList.add('hidden');
    const enable = window.electronAPI && window.electronAPI.enableHotkeys;
    if (enable) enable();
  }

  async function openSetupGuide(guideId) {
    const modal = $('setup-guides-modal');
    if (!modal) return false;
    try {
      const catalog = await loadCatalog();
      const guide = findGuide(catalog, guideId);
      if (!guide) {
        console.warn('[SetupGuides] Unknown guide:', guideId);
        return false;
      }
      renderGuide(guide);
      ensureModalOnBody(modal);
      modal.classList.remove('hidden');
      const disable = window.electronAPI && window.electronAPI.disableHotkeys;
      if (disable) disable();
      return true;
    } catch (err) {
      console.warn('[SetupGuides] Failed to open guide', err);
      return false;
    }
  }

  async function openSetupGuidesHome() {
    try {
      const catalog = await loadCatalog();
      const first = (catalog.guides || [])[0];
      if (first) return openSetupGuide(first.id);
    } catch (e) {
      /* ignore */
    }
    return false;
  }

  function bind() {
    $('setup-guides-modal-close')?.addEventListener('click', closeSetupGuidesModal);
    $('setup-guides-modal')?.addEventListener('click', (e) => {
      if (e.target === $('setup-guides-modal')) closeSetupGuidesModal();
    });
  }

  window.VDSetupGuidesViewer = {
    openSetupGuide,
    openSetupGuidesHome,
    closeSetupGuidesModal,
  };
  window.closeSetupGuidesModal = closeSetupGuidesModal;

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bind);
  } else {
    bind();
  }
})();