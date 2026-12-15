/**
 * Subathon: extract reward rules from image or voice/text (Pro + BYOK), confirm before apply.
 */
(function () {
  function $(id) {
    return document.getElementById(id);
  }

  function setStatus(text) {
    const el = $('subathon-ai-status');
    if (el) el.textContent = text || '';
  }

  async function hasProAi() {
    if (!window.electronAPI || typeof window.electronAPI.licenseGetStatus !== 'function') {
      return false;
    }
    const status = await window.electronAPI.licenseGetStatus();
    return !!(status && status.aiAssistant);
  }

  async function refreshSubathonAiGate() {
    const licensed = await hasProAi();
    $('subathon-ai-free-upsell')?.classList.toggle('hidden', licensed);
    $('subathon-ai-pro-tools')?.classList.toggle('hidden', !licensed);
    return licensed;
  }

  async function openUpgrade() {
    if (window.electronAPI && typeof window.electronAPI.licenseOpenPurchaseUrl === 'function') {
      const result = await window.electronAPI.licenseOpenPurchaseUrl();
      if (result && !result.success && window.vdLicense && window.vdLicense.showUpsell) {
        window.vdLicense.showUpsell(result.error || 'Open Preferences → License to get VirtualDeck Pro.');
      }
      return;
    }
    if (window.vdLicense && window.vdLicense.showUpsell) {
      window.vdLicense.showUpsell('Open Preferences → License to get VirtualDeck Pro.');
    }
  }

  function readFileAsDataUrl(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = () => reject(reader.error);
      reader.readAsDataURL(file);
    });
  }

  async function ensureApiKeyOrPrompt() {
    const settings = await window.electronAPI?.aiLlmGetSettings?.();
    if (settings?.success && settings.settings?.hasApiKey) return true;
    const go = window.confirm(
      'VirtualDeck needs your LLM API key (bring your own key) to read rules.\n\nOpen Settings → Preferences → AI provider to add one?',
    );
    if (go && window.vdAiProviderSettings?.openPreferencesAiSection) {
      window.vdAiProviderSettings.openPreferencesAiSection();
    }
    if (go && window.vdNeedHelp?.openHelpUrl) {
      window.vdNeedHelp.openHelpUrl('https://virtualdeck.app/help/ai-api-key');
    }
    return false;
  }

  async function promptProRequired() {
    await refreshSubathonAiGate();
    if (window.vdUpgradePrompt && typeof window.vdUpgradePrompt.promptAtMoment === 'function') {
      await window.vdUpgradePrompt.promptAtMoment('aiPro', {
        benefit:
          'Set up subathon rewards from an image or voice with VirtualDeck Pro (bring your own AI API key).',
      });
      return;
    }
    if (window.vdLicense && typeof window.vdLicense.showUpsell === 'function') {
      window.vdLicense.showUpsell(
        'Set up from image or voice is a Pro feature. Open Preferences → License to upgrade.',
        'aiPro',
      );
    }
  }

  async function runExtract({ text, imageDataUrl }) {
    if (!(await hasProAi())) {
      await promptProRequired();
      return;
    }
    if (!(await ensureApiKeyOrPrompt())) return;
    setStatus('Asking your AI provider…');
    const result = await window.electronAPI.aiExtractSubathonRules({
      text,
      imageDataUrl,
    });
    if (!result || !result.ok) {
      if (result?.error === 'PRO_REQUIRED' || result?.error === 'NO_API_KEY') {
        if (result.error === 'PRO_REQUIRED') await refreshSubathonAiGate();
        else await ensureApiKeyOrPrompt();
      }
      setStatus(result?.message || result?.error || 'Extraction failed');
      return;
    }
    setStatus('Review the values below, edit if needed, then Apply.');
    window.vdAiFeatureConfirm?.openConfirmPreview(result.preview, async (fields) => {
      const applied = await window.electronAPI?.subathonApplyAiPreview?.(fields);
      if (applied?.success && window.vdSubathonPanel?.applyRewardPatch) {
        await window.vdSubathonPanel.applyRewardPatch(applied.patch, applied.config);
        setStatus('Applied to subathon reward fields. Click Save settings when ready.');
      } else {
        setStatus((applied && applied.error) || 'Could not apply settings');
      }
    });
  }

  async function onImageFile(file) {
    if (!(await hasProAi())) {
      await promptProRequired();
      return;
    }
    if (!file || !file.type.startsWith('image/')) {
      setStatus('Please drop an image file (PNG, JPG, etc.).');
      return;
    }
    try {
      const dataUrl = await readFileAsDataUrl(file);
      await runExtract({ imageDataUrl: dataUrl });
    } catch (err) {
      setStatus('Could not read image.');
    }
  }

  function bind() {
    $('subathon-ai-upgrade-btn')?.addEventListener('click', () => {
      openUpgrade();
    });

    const drop = $('subathon-ai-dropzone');
    const fileInput = $('subathon-ai-file-input');
    drop?.addEventListener('click', () => {
      if ($('subathon-ai-pro-tools')?.classList.contains('hidden')) {
        openUpgrade();
        return;
      }
      fileInput?.click();
    });
    fileInput?.addEventListener('change', () => {
      const f = fileInput.files && fileInput.files[0];
      if (f) onImageFile(f);
      fileInput.value = '';
    });
    drop?.addEventListener('dragover', (e) => {
      e.preventDefault();
      drop.classList.add('drag-over');
    });
    drop?.addEventListener('dragleave', () => drop.classList.remove('drag-over'));
    drop?.addEventListener('drop', (e) => {
      e.preventDefault();
      drop.classList.remove('drag-over');
      if ($('subathon-ai-pro-tools')?.classList.contains('hidden')) {
        openUpgrade();
        return;
      }
      const f = e.dataTransfer?.files?.[0];
      if (f) onImageFile(f);
    });

    $('subathon-ai-voice-btn')?.addEventListener('click', async () => {
      if (!(await hasProAi())) {
        await promptProRequired();
        return;
      }
      const text = window.prompt(
        'Describe your subathon rules (or use Raven voice: e.g. "subs add 5 minutes, 100 bits add 2 minutes"):',
      );
      if (text && text.trim()) await runExtract({ text: text.trim() });
    });

    $('subathon-ai-text-btn')?.addEventListener('click', async () => {
      if (!(await hasProAi())) {
        await promptProRequired();
        return;
      }
      const text = $('subathon-ai-text-input')?.value?.trim();
      if (!text) {
        setStatus('Type or paste your rules first.');
        return;
      }
      await runExtract({ text });
    });

    window.addEventListener('vd-raven-subathon-intent', async (ev) => {
      if (!(await hasProAi())) return;
      const text = ev?.detail?.text;
      if (text) await runExtract({ text });
    });

    if (window.electronAPI && window.electronAPI.onLicenseStatusChanged) {
      window.electronAPI.onLicenseStatusChanged(() => {
        refreshSubathonAiGate();
      });
    }
  }

  document.addEventListener('DOMContentLoaded', () => {
    bind();
    refreshSubathonAiGate();
  });

  window.vdSubathonAiSetup = { refreshSubathonAiGate, hasProAi };
})();