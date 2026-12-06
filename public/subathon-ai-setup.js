/**
 * Subathon: extract reward rules from image or voice/text, confirm before apply.
 */
(function () {
  function $(id) {
    return document.getElementById(id);
  }

  function setStatus(text) {
    const el = $('subathon-ai-status');
    if (el) el.textContent = text || '';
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
      'VirtualDeck needs an LLM API key to read your rules.\n\nOpen Edit → Preferences → AI provider to add one?',
    );
    if (go && window.vdAiProviderSettings?.openPreferencesAiSection) {
      window.vdAiProviderSettings.openPreferencesAiSection();
      if (window.vdAiProviderSettings?.openGuide) window.vdAiProviderSettings.openGuide('openai');
    }
    return false;
  }

  async function runExtract({ text, imageDataUrl }) {
    if (!(await ensureApiKeyOrPrompt())) return;
    setStatus('Asking your AI provider…');
    const result = await window.electronAPI.aiExtractSubathonRules({
      text,
      imageDataUrl,
    });
    if (!result || !result.ok) {
      if (result?.error === 'NO_API_KEY') {
        await ensureApiKeyOrPrompt();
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
    const drop = $('subathon-ai-dropzone');
    const fileInput = $('subathon-ai-file-input');
    drop?.addEventListener('click', () => fileInput?.click());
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
      const f = e.dataTransfer?.files?.[0];
      if (f) onImageFile(f);
    });

    $('subathon-ai-voice-btn')?.addEventListener('click', async () => {
      const text = window.prompt(
        'Describe your subathon rules (or use Raven voice: e.g. "subs add 5 minutes, 100 bits add 2 minutes"):',
      );
      if (text && text.trim()) await runExtract({ text: text.trim() });
    });

    $('subathon-ai-text-btn')?.addEventListener('click', async () => {
      const text = $('subathon-ai-text-input')?.value?.trim();
      if (!text) {
        setStatus('Type or paste your rules first.');
        return;
      }
      await runExtract({ text });
    });

    window.addEventListener('vd-raven-subathon-intent', async (ev) => {
      const text = ev?.detail?.text;
      if (text) await runExtract({ text });
    });
  }

  document.addEventListener('DOMContentLoaded', bind);
})();