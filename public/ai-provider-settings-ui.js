/**
 * Shared BYOK LLM provider settings (Preferences) + API key how-to guides.
 */
(function () {
  const CUSTOM_MODEL_VALUE = '__custom__';
  let cachedProviders = [];

  async function getLicenseAi() {
    if (!window.electronAPI || typeof window.electronAPI.licenseGetStatus !== 'function') return false;
    const status = await window.electronAPI.licenseGetStatus();
    return !!(status && status.aiAssistant);
  }

  function $(id) {
    return document.getElementById(id);
  }

  function openPreferencesAiSection() {
    if (window.electronAPI && window.electronAPI.openPreferences) {
      window.electronAPI.openPreferences();
    }
    const section = $('shared-ai-llm-preferences-section');
    section?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function setCustomModelVisible(show) {
    const custom = $('ai-llm-model-custom');
    if (!custom) return;
    custom.classList.toggle('hidden', !show);
    custom.setAttribute('aria-hidden', show ? 'false' : 'true');
  }

  function populateModelSelect(providerId, models, selected) {
    const sel = $('ai-llm-model-select');
    const custom = $('ai-llm-model-custom');
    if (!sel) return;
    const list = Array.isArray(models) && models.length ? models : [];
    const p = cachedProviders.find((x) => x.id === providerId);
    if (!list.length && p && p.defaultModel) list.push(p.defaultModel);

    sel.innerHTML = '';
    let matched = false;
    for (const m of list) {
      const opt = document.createElement('option');
      opt.value = m;
      opt.textContent = m;
      if (m === selected) {
        opt.selected = true;
        matched = true;
      }
      sel.appendChild(opt);
    }
    const customOpt = document.createElement('option');
    customOpt.value = CUSTOM_MODEL_VALUE;
    customOpt.textContent = 'Custom model…';
    sel.appendChild(customOpt);

    if (selected && !matched && list.indexOf(selected) < 0) {
      sel.value = CUSTOM_MODEL_VALUE;
      if (custom) custom.value = selected;
      setCustomModelVisible(true);
    } else {
      if (!matched && list.length) {
        sel.value = list[0];
      }
      if (custom) custom.value = '';
      setCustomModelVisible(sel.value === CUSTOM_MODEL_VALUE);
    }
  }

  function readEffectiveModel() {
    const sel = $('ai-llm-model-select');
    if (!sel) return '';
    if (sel.value === CUSTOM_MODEL_VALUE) {
      return ($('ai-llm-model-custom')?.value || '').trim();
    }
    return sel.value;
  }

  function onModelSelectChanged() {
    setCustomModelVisible($('ai-llm-model-select')?.value === CUSTOM_MODEL_VALUE);
  }

  function populateProviderSelect(providers, selected) {
    const sel = $('ai-llm-provider-select');
    if (!sel) return;
    sel.innerHTML = '';
    for (const p of providers || []) {
      const opt = document.createElement('option');
      opt.value = p.id;
      opt.textContent = p.label;
      if (p.id === selected) opt.selected = true;
      sel.appendChild(opt);
    }
  }

  function onProviderChanged() {
    const id = $('ai-llm-provider-select')?.value;
    const p = cachedProviders.find((x) => x.id === id);
    if (p) populateModelSelect(p.id, p.models, p.defaultModel);
    onModelSelectChanged();
    const keyInput = $('ai-llm-api-key');
    if (keyInput && p) keyInput.placeholder = p.keyPlaceholder || 'API key…';
  }

  function renderGuide(providerId, guides) {
    const host = $('ai-llm-guide-steps');
    const sub = $('ai-llm-guide-subscription-note');
    const link = $('ai-llm-guide-external-link');
    const title = $('ai-llm-guide-title');
    const guide = guides && guides[providerId];
    if (!guide || !host) return;
    if (title) title.textContent = guide.title || 'API key guide';
    if (sub) sub.textContent = guide.subscriptionNote || '';
    host.innerHTML = '';
  const ol = document.createElement('ol');
    ol.className = 'ai-llm-guide-ol';
    for (const step of guide.steps || []) {
      const li = document.createElement('li');
      li.textContent = step;
      ol.appendChild(li);
    }
    host.appendChild(ol);
    if (link && guide.link) {
      link.href = guide.link.url;
      link.textContent = guide.link.label;
      link.style.display = '';
    } else if (link) {
      link.style.display = 'none';
    }
  }

  function openGuide(providerId) {
    const id = providerId || $('ai-llm-provider-select')?.value || 'openai';
    if (window.__aiLlmGuides) renderGuide(id, window.__aiLlmGuides);
    $('ai-llm-guide-modal')?.classList.remove('hidden');
  }

  function closeGuide() {
    $('ai-llm-guide-modal')?.classList.add('hidden');
  }

  async function refreshAiLlmPanel() {
    const msg = $('ai-llm-save-message');
    if (!window.electronAPI || !window.electronAPI.aiLlmGetSettings) {
      return null;
    }
    const data = await window.electronAPI.aiLlmGetSettings();
    if (!data || !data.success) {
      if (msg) msg.textContent = (data && data.error) || 'Could not load AI settings';
      return null;
    }
    cachedProviders = data.providers || [];
    window.__aiLlmGuides = data.guides || {};
    populateProviderSelect(cachedProviders, data.settings.provider);
    populateModelSelect(data.settings.provider, data.settings.models, data.settings.model);
    const keyInput = $('ai-llm-api-key');
    if (keyInput) {
      keyInput.value = '';
      keyInput.placeholder = data.settings.hasApiKey ? 'Saved (enter new key to replace)' : 'API key…';
    }
    const status = $('ai-llm-status-line');
    if (status) {
      const keyState = data.settings.hasApiKey ? 'API key saved' : 'API key missing';
      status.textContent = `${data.settings.providerLabel} · ${data.settings.model} · ${keyState}`;
    }
    const proNote = $('ai-llm-raven-pro-note');
    const licensed = await getLicenseAi();
    if (proNote) {
      proNote.style.display = licensed ? 'none' : '';
    }
    if (window.vdSubathonAiSetup && window.vdSubathonAiSetup.refreshSubathonAiGate) {
      await window.vdSubathonAiSetup.refreshSubathonAiGate();
    }
    return data.settings;
  }

  async function saveAiLlmSettings() {
    const msg = $('ai-llm-save-message');
    if (!window.electronAPI || !window.electronAPI.aiLlmSaveSettings) return;
    const model = readEffectiveModel();
    if ($('ai-llm-model-select')?.value === CUSTOM_MODEL_VALUE && !model) {
      if (msg) msg.textContent = 'Enter a custom model ID or pick a preset model.';
      return;
    }
    const payload = {
      provider: $('ai-llm-provider-select')?.value,
      model: model || undefined,
    };
    const key = $('ai-llm-api-key')?.value?.trim();
    if (key) payload.apiKey = key;
    if (!key && !payload.provider && !payload.model) {
      if (msg) msg.textContent = 'Change provider/model or enter a new API key.';
      return;
    }
    if (msg) msg.textContent = 'Saving…';
    const result = await window.electronAPI.aiLlmSaveSettings(payload);
    if (result && result.success) {
      if (msg) {
        const warn = Array.isArray(result.warnings) && result.warnings.length ? ` (${result.warnings.join(' ')})` : '';
        msg.textContent = `AI provider settings saved.${warn}`;
      }
      $('ai-llm-api-key').value = '';
      await refreshAiLlmPanel();
      if (window.refreshRavenSetupPanel) await window.refreshRavenSetupPanel();
    } else if (msg) {
      msg.textContent = (result && result.error) || 'Could not save settings';
    }
  }

  async function testAiLlmConnection() {
    const msg = $('ai-llm-save-message');
    if (!window.electronAPI || !window.electronAPI.aiLlmTestConnection) return;
    if (msg) msg.textContent = 'Testing connection…';
    const key = $('ai-llm-api-key')?.value?.trim();
    const result = await window.electronAPI.aiLlmTestConnection({
      provider: $('ai-llm-provider-select')?.value,
      apiKey: key || undefined,
    });
    if (msg) {
      msg.textContent = result && result.ok
        ? 'Connection successful.'
        : `Test failed: ${(result && result.error) || 'unknown error'}`;
    }
  }

  function bind() {
    $('ai-llm-provider-select')?.addEventListener('change', onProviderChanged);
    $('ai-llm-model-select')?.addEventListener('change', onModelSelectChanged);
    $('ai-llm-save-btn')?.addEventListener('click', saveAiLlmSettings);
    $('ai-llm-test-btn')?.addEventListener('click', testAiLlmConnection);
    $('ai-llm-howto-btn')?.addEventListener('click', () => openGuide($('ai-llm-provider-select')?.value));
    $('ai-llm-guide-close')?.addEventListener('click', closeGuide);
    $('ai-llm-guide-backdrop')?.addEventListener('click', closeGuide);
    if (window.electronAPI && window.electronAPI.onOpenPreferences) {
      window.electronAPI.onOpenPreferences(() => refreshAiLlmPanel());
    }
  }

  document.addEventListener('DOMContentLoaded', () => {
    bind();
    refreshAiLlmPanel();
  });

  window.vdAiProviderSettings = {
    refreshAiLlmPanel,
    openGuide,
    closeGuide,
    openPreferencesAiSection,
  };
})();