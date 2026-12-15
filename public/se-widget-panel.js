/**
 * Tools → Custom Goal Widget (StreamElements-compatible packs)
 */
(function () {
  const state = { panel: null, overlayUrl: '', previewReady: false };
  let liveSaveTimer = null;

  const FONT_OPTIONS = [
    { value: 'Roboto', label: 'Roboto (Google)' },
    { value: 'Open Sans', label: 'Open Sans (Google)' },
    { value: 'Montserrat', label: 'Montserrat (Google)' },
    { value: 'Poppins', label: 'Poppins (Google)' },
    { value: 'Inter', label: 'Inter (Google)' },
    { value: 'Oswald', label: 'Oswald (Google)' },
    { value: 'Raleway', label: 'Raleway (Google)' },
    { value: 'Nunito', label: 'Nunito (Google)' },
    { value: 'Lato', label: 'Lato (Google)' },
    { value: 'Source Sans 3', label: 'Source Sans 3 (Google)' },
    { value: 'Arial', label: 'Arial (web-safe)' },
    { value: 'Helvetica', label: 'Helvetica (web-safe)' },
    { value: 'Verdana', label: 'Verdana (web-safe)' },
    { value: 'Tahoma', label: 'Tahoma (web-safe)' },
    { value: 'Trebuchet MS', label: 'Trebuchet MS (web-safe)' },
    { value: 'Georgia', label: 'Georgia (web-safe)' },
    { value: 'Times New Roman', label: 'Times New Roman (web-safe)' },
    { value: 'Courier New', label: 'Courier New (web-safe)' },
    { value: 'Segoe UI', label: 'Segoe UI (system)' },
  ];

  function $(id) {
    return document.getElementById(id);
  }

  function api(name) {
    return window.electronAPI && window.electronAPI[name];
  }

  function fitPreview() {
    const viewport = document.querySelector('#se-widget-panel-modal .se-widget-preview-viewport');
    const stage = $('se-widget-preview-stage');
    if (!viewport || !stage) return;
    const w = viewport.clientWidth;
    const h = viewport.clientHeight || (w * 9) / 16;
    if (w <= 0) return;
    const scale = Math.min(w / 1920, h / 1080);
    stage.style.transform = `scale(${scale})`;
  }

  async function refreshPreviewUrl() {
    const widgetId = state.panel?.activeWidgetId;
    let url = '';
    if (api('getSeWidgetUrl')) url = await api('getSeWidgetUrl')(widgetId);
    if (!url) {
      url = widgetId
        ? `http://localhost:8080/se-widget/${encodeURIComponent(widgetId)}`
        : 'http://localhost:8080/se-widget';
    }
    state.overlayUrl = url;
    const el = $('se-widget-overlay-url');
    if (el) el.textContent = url;
    renderWidgetUrlList(state.panel);
    const frame = $('se-widget-preview-frame');
    if (frame) {
      state.previewReady = false;
      frame.onload = () => {
        state.previewReady = true;
        fitPreview();
      };
      frame.src = `${url.split('?')[0]}?preview=1&t=${Date.now()}`;
    }
    fitPreview();
  }

  function renderWidgetUrlList(payload) {
    const host = $('se-widget-url-list');
    if (!host) return;
    host.innerHTML = '';
    const widgets = (payload && payload.widgets) || [];
    widgets.forEach((w) => {
      const row = document.createElement('div');
      row.className = 'hydration-row se-widget-url-row';
      const label = document.createElement('span');
      label.textContent = w.builtin ? `${w.name} (sample)` : w.name;
      label.style.minWidth = '120px';
      const code = document.createElement('code');
      const path = w.overlayPath || `/se-widget/${encodeURIComponent(w.id)}`;
      const full = `http://localhost:8080${path}`;
      code.textContent = full;
      code.style.flex = '1';
      code.style.fontSize = '11px';
      code.style.wordBreak = 'break-all';
      const copy = document.createElement('button');
      copy.type = 'button';
      copy.className = 'action-btn secondary';
      copy.textContent = 'Copy';
      copy.title = 'Copy browser source URL';
      copy.addEventListener('click', () => {
        navigator.clipboard?.writeText(full).then(() => {
          if (typeof showCustomAlert === 'function') {
            showCustomAlert(`Copied URL for ${w.name}`, 'success');
          }
        });
      });
      row.appendChild(label);
      row.appendChild(code);
      row.appendChild(copy);
      host.appendChild(row);
    });
  }

  function renderFieldInput(field, value) {
    const row = document.createElement('div');
    row.className = 'se-field-row';
    row.dataset.fieldKey = field.key;
    const id = `se-field-${field.key}`;
    const label = document.createElement('label');
    label.setAttribute('for', id);
    label.textContent = field.label || field.key;
    row.appendChild(label);

    let input;
    switch (field.type) {
      case 'checkbox':
        input = document.createElement('input');
        input.type = 'checkbox';
        input.id = id;
        input.checked = !!value;
        row.appendChild(input);
        break;
      case 'colorpicker':
        input = document.createElement('input');
        input.type = 'color';
        input.id = id;
        input.value = String(value || '#ffffff').slice(0, 7);
        row.appendChild(input);
        break;
      case 'slider':
      case 'number':
        input = document.createElement('input');
        input.type = field.type === 'slider' ? 'range' : 'number';
        input.id = id;
        if (field.min != null) input.min = field.min;
        if (field.max != null) input.max = field.max;
        if (field.step != null) input.step = field.step;
        input.value = value != null ? value : '';
        row.appendChild(input);
        break;
      case 'dropdown':
        input = document.createElement('select');
        input.id = id;
        Object.entries(field.options || {}).forEach(([val, lab]) => {
          const opt = document.createElement('option');
          opt.value = val;
          opt.textContent = lab;
          if (val === value) opt.selected = true;
          input.appendChild(opt);
        });
        row.appendChild(input);
        break;
      case 'image-input':
      case 'sound-input':
      case 'video-input':
        input = document.createElement('input');
        input.type = 'text';
        input.id = id;
        input.placeholder = 'URL or /media/… path';
        input.value = value != null ? String(value) : '';
        row.appendChild(input);
        break;
      case 'googleFont': {
        input = document.createElement('select');
        input.id = id;
        input.className = 'se-font-select';
        const current = value != null ? String(value) : 'Roboto';
        const known = new Set(FONT_OPTIONS.map((f) => f.value));
        FONT_OPTIONS.forEach((f) => {
          const opt = document.createElement('option');
          opt.value = f.value;
          opt.textContent = f.label;
          opt.style.fontFamily = f.value;
          if (f.value === current) opt.selected = true;
          input.appendChild(opt);
        });
        if (current && !known.has(current)) {
          const opt = document.createElement('option');
          opt.value = current;
          opt.textContent = `${current} (custom)`;
          opt.selected = true;
          input.appendChild(opt);
        }
        input.addEventListener('change', () => {
          input.style.fontFamily = input.value;
        });
        input.style.fontFamily = current;
        row.appendChild(input);
        break;
      }
      default:
        input = document.createElement('input');
        input.type = 'text';
        input.id = id;
        input.value = value != null ? String(value) : '';
        row.appendChild(input);
    }
    return row;
  }

  function readFieldValues(fieldsRoot, fieldDefs) {
    const out = {};
    (fieldDefs?.list || []).forEach((f) => {
      const row = fieldsRoot.querySelector(`[data-field-key="${f.key}"]`);
      if (!row) return;
      const input = row.querySelector('input, select');
      if (!input) return;
      if (input.type === 'checkbox') out[f.key] = input.checked;
      else if (f.type === 'number' || f.type === 'slider') out[f.key] = Number(input.value);
      else out[f.key] = input.value;
    });
    return out;
  }

  function renderFields(statePayload) {
    const root = $('se-widget-fields-root');
    if (!root) return;
    root.innerHTML = '';
    const defs = statePayload.fieldsUi || { list: [] };
    const data = statePayload.fieldData || {};
    defs.list.forEach((field) => {
      root.appendChild(renderFieldInput(field, data[field.key]));
    });
  }

  function renderWidgetSelect(statePayload) {
    const sel = $('se-widget-select');
    if (!sel) return;
    sel.innerHTML = '';
    (statePayload.widgets || []).forEach((w) => {
      const opt = document.createElement('option');
      opt.value = w.id;
      opt.textContent = w.builtin ? `${w.name} (sample)` : w.name;
      if (w.id === statePayload.activeWidgetId) opt.selected = true;
      sel.appendChild(opt);
    });
  }

  function renderGoals(runtime) {
    const goals = (runtime && runtime.goals) || {};
    const set = (id, val) => {
      const el = $(id);
      if (el && val != null) el.value = val.target != null ? val.target : '';
    };
    set('se-goal-follower-target', goals.follower || {});
    set('se-goal-subscriber-target', goals.subscriber || {});
    set('se-goal-cheer-target', goals.cheer || {});
    set('se-goal-tip-target', goals.tip || {});

    const prog = (id, val) => {
      const el = $(id);
      if (el) {
        const g = val || {};
        el.value = g.progress != null ? g.progress : '';
      }
    };
    prog('se-goal-follower-progress', goals.follower);
    prog('se-goal-subscriber-progress', goals.subscriber);
    prog('se-goal-cheer-progress', goals.cheer);
    prog('se-goal-tip-progress', goals.tip);
  }

  function applyPanelState(payload) {
    state.panel = payload;
    renderWidgetSelect(payload);
    renderFields(payload);
    renderGoals(payload.runtime);
    const gate = $('se-widget-import-gate');
    if (gate) {
      gate.textContent = payload.canImport?.allowed
        ? 'Pro active — you can import Etsy / StreamElements widget zips.'
        : payload.canImport?.reason ||
          'Importing custom packs requires VirtualDeck Pro. The sample goal bar is included free.';
    }
    const importBtn = $('se-widget-import-btn');
    if (importBtn) importBtn.disabled = !payload.canImport?.allowed;
  }

  async function loadPanel() {
    if (!api('seWidgetGetPanelState')) return;
    const res = await api('seWidgetGetPanelState')();
    if (res && res.ok) {
      applyPanelState(res.state);
    }
    await refreshPreviewUrl();
  }

  async function saveFields(opts) {
    const silent = !!(opts && opts.silent);
    const root = $('se-widget-fields-root');
    if (!root || !state.panel) return;
    const fieldData = readFieldValues(root, state.panel.fieldsUi);
    await api('seWidgetSaveFields')({ fieldData, widgetId: state.panel.activeWidgetId });
    if (api('seWidgetReloadOverlay')) await api('seWidgetReloadOverlay')();
    if (!silent) await loadPanel();
    else {
      // Refresh preview iframe so look changes appear live without full panel reload.
      await refreshPreviewUrl();
    }
  }

  function scheduleLiveFieldSave() {
    clearTimeout(liveSaveTimer);
    liveSaveTimer = setTimeout(() => {
      saveFields({ silent: true }).catch((err) => console.warn('[SE Widget] live save failed', err));
    }, 400);
  }

  async function saveGoals() {
    const goals = {
      follower: {
        target: Number($('se-goal-follower-target')?.value) || 100,
        progress: readOptionalNumber('se-goal-follower-progress'),
      },
      subscriber: {
        target: Number($('se-goal-subscriber-target')?.value) || 50,
        progress: readOptionalNumber('se-goal-subscriber-progress'),
      },
      cheer: {
        target: Number($('se-goal-cheer-target')?.value) || 1000,
        progress: readOptionalNumber('se-goal-cheer-progress'),
      },
      tip: {
        target: Number($('se-goal-tip-target')?.value) || 100,
        progress: readOptionalNumber('se-goal-tip-progress'),
      },
    };
    await api('seWidgetSaveGoals')({ goals });
    await loadPanel();
  }

  function readOptionalNumber(id) {
    const raw = $(id)?.value;
    if (raw === '' || raw == null) return null;
    const n = Number(raw);
    return Number.isFinite(n) ? n : null;
  }

  function showPanel() {
    const modal = $('se-widget-panel-modal');
    if (!modal) return;
    modal.classList.remove('hidden');
    loadPanel().catch(console.error);
    setTimeout(fitPreview, 120);
    window.addEventListener('resize', fitPreview);
  }

  function hidePanel() {
    const modal = $('se-widget-panel-modal');
    if (modal) modal.classList.add('hidden');
    window.removeEventListener('resize', fitPreview);
  }

  async function openHelp() {
    if (window.VDHelpLinks && window.VDHelpLinks.openHelpGuide) {
      await window.VDHelpLinks.openHelpGuide('custom-goal-widget');
      return;
    }
    if (!api('seWidgetOpenHelp')) return;
    const result = await api('seWidgetOpenHelp')();
    if (result && result.success === false && result.error) {
      console.warn('[SE Widget] help link failed:', result.error);
    }
  }

  function bind() {
    $('menu-tools-se-widget')?.addEventListener('click', (e) => {
      e.preventDefault();
      showPanel();
    });
    $('se-widget-panel-close')?.addEventListener('click', hidePanel);
    $('se-widget-panel-backdrop')?.addEventListener('click', hidePanel);
    $('se-widget-help-link')?.addEventListener('click', (e) => {
      e.preventDefault();
      openHelp().catch(console.error);
    });
    $('se-widget-import-btn')?.addEventListener('click', async () => {
      const res = await api('seWidgetImportZip')();
      if (res?.ok) await loadPanel();
      else if (res?.errors?.length && !res.cancelled) {
        if (typeof showCustomAlert === 'function') showCustomAlert(res.errors.join('\n'), 'error');
        else alert(res.errors.join('\n'));
      }
    });
    $('se-widget-duplicate-btn')?.addEventListener('click', async () => {
      const res = await api('seWidgetDuplicate')?.(state.panel?.activeWidgetId);
      if (res?.ok) {
        await loadPanel();
        if (typeof showCustomAlert === 'function') {
          showCustomAlert('Added another tracking widget with its own OBS URL.', 'success');
        }
      } else if (res?.errors?.length) {
        if (window.vdLicense && /Pro/i.test(res.errors.join(' '))) {
          window.vdLicense.showUpsell(res.errors.join('\n'), 'aiPro');
        } else if (typeof showCustomAlert === 'function') {
          showCustomAlert(res.errors.join('\n'), 'error');
        } else alert(res.errors.join('\n'));
      }
    });
    $('se-widget-save-fields-btn')?.addEventListener('click', () => saveFields().catch(console.error));
    $('se-widget-save-goals-btn')?.addEventListener('click', () => saveGoals().catch(console.error));
    $('se-widget-select')?.addEventListener('change', async (e) => {
      await api('seWidgetSetActive')(e.target.value);
      await loadPanel();
    });
    $('se-widget-copy-url-btn')?.addEventListener('click', () => {
      const text = state.overlayUrl || $('se-widget-overlay-url')?.textContent || '';
      navigator.clipboard?.writeText(text).then(() => {
        if (typeof showCustomAlert === 'function') showCustomAlert('Widget URL copied.', 'success');
      });
    });
    $('se-widget-reset-session-btn')?.addEventListener('click', async () => {
      await api('seWidgetResetSession')();
      await loadPanel();
    });
    document.querySelectorAll('[data-se-sim]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        await api('seWidgetSimulate')(btn.getAttribute('data-se-sim'));
      });
    });
    const fieldsRoot = $('se-widget-fields-root');
    fieldsRoot?.addEventListener('input', scheduleLiveFieldSave);
    fieldsRoot?.addEventListener('change', scheduleLiveFieldSave);
    api('onSeWidgetStateChanged')?.((data) => {
      if (data) applyPanelState(data);
    });
  }

  document.addEventListener('DOMContentLoaded', () => {
    bind();
  });

  window.closeSeWidgetPanel = hidePanel;
})();