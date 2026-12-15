/**
 * Raven API key setup in Preferences + post-license prompts.
 */
(function () {
  const AI_DASHBOARD_COMPONENT_ID = 'ai-dashboard-controls';

  async function getLicenseAi() {
    if (!window.electronAPI || typeof window.electronAPI.licenseGetStatus !== 'function') {
      return false;
    }
    const status = await window.electronAPI.licenseGetStatus();
    return !!(status && status.aiAssistant);
  }

  function applySavedKeyPlaceholders(setup) {
    const ttsInput = document.getElementById('raven-tts-api-key');
    if (ttsInput) {
      ttsInput.value = '';
      ttsInput.placeholder = setup && setup.hasTtsKey ? 'Saved (enter new key to replace)' : 'xi-…';
    }
  }

  async function refreshRavenSetupPanel() {
    const section = document.getElementById('raven-api-preferences-section');
    const statusLine = document.getElementById('raven-api-status-line');
    const licensed = await getLicenseAi();
    if (section) {
      section.style.display = '';
    }
    if (!licensed) {
      if (statusLine) statusLine.textContent = '';
      if (window.vdUpgradePrompt) {
        await window.vdUpgradePrompt.renderInline(
          window.vdUpgradePrompt.mergePreset('ravenPro', { mount: '#vd-upgrade-raven-mount' }),
        );
      }
      return null;
    }
    const ravenMount = document.getElementById('vd-upgrade-raven-mount');
    if (ravenMount) ravenMount.innerHTML = '';
    if (!window.electronAPI || typeof window.electronAPI.ravenGetSetupStatus !== 'function') {
      if (statusLine) statusLine.textContent = '';
      return null;
    }
    const setup = await window.electronAPI.ravenGetSetupStatus();
    applySavedKeyPlaceholders(setup);
    if (statusLine && setup) {
      const llm = (setup.llm && setup.llm.providerLabel) || setup.llmProvider || 'openai';
      const tts = setup.ttsProvider || 'elevenlabs';
      const llmState = setup.hasLlmKey ? `LLM configured (${llm})` : 'LLM key missing — set AI provider above';
      const ttsState = setup.hasTtsKey ? 'ElevenLabs key saved' : 'ElevenLabs key missing';
      if (setup.configured) {
        statusLine.textContent = `Raven ready. ${llmState}; ${ttsState}.`;
      } else {
        statusLine.textContent = `Not ready — ${llmState}; ${ttsState}.`;
      }
    }
    if (window.vdServiceGates && window.vdServiceGates.refreshRavenGate) {
      await window.vdServiceGates.refreshRavenGate();
    }
    return setup;
  }

  async function applyAiDashboardVisibility() {
    const el = document.getElementById(AI_DASHBOARD_COMPONENT_ID);
    const checkbox = document.getElementById('toggle-ai-dashboard');
    if (!el) return;
    let eligible = false;
    try {
      const licensed = await getLicenseAi();
      let setup = null;
      if (licensed && window.electronAPI && window.electronAPI.ravenGetSetupStatus) {
        setup = await window.electronAPI.ravenGetSetupStatus();
      }
      eligible = licensed && setup && setup.configured;
    } catch (err) {
      console.warn('[Raven setup] dashboard visibility check failed', err);
    }
    if (!eligible) {
      el.classList.add('hidden');
      el.setAttribute('aria-hidden', 'true');
      if (checkbox) checkbox.checked = false;
      return;
    }
    let prefs = {};
    try {
      prefs = JSON.parse(localStorage.getItem('vdVisibility') || '{}');
    } catch (e) {
      prefs = {};
    }
    const visible = prefs.hasOwnProperty(AI_DASHBOARD_COMPONENT_ID)
      ? !!prefs[AI_DASHBOARD_COMPONENT_ID]
      : true;
    if (checkbox) checkbox.checked = visible;
    el.classList.toggle('hidden', !visible);
    el.setAttribute('aria-hidden', visible ? 'false' : 'true');
  }

  function bindRavenPreferences() {
    const saveBtn = document.getElementById('raven-api-save-btn');
    const openBtn = document.getElementById('raven-open-env-btn');
    const msg = document.getElementById('raven-api-save-message');

    if (saveBtn) {
      saveBtn.addEventListener('click', async () => {
        if (!window.electronAPI || !window.electronAPI.ravenSaveApiKeys) return;
        const payload = {};
        const ttsInput = document.getElementById('raven-tts-api-key');
        if (ttsInput && ttsInput.value.trim()) payload.ttsApiKey = ttsInput.value.trim();
        if (!payload.ttsApiKey) {
          if (msg) msg.textContent = 'Enter an ElevenLabs key to save (leave blank to keep existing).';
          return;
        }
        if (msg) msg.textContent = 'Checking keys…';
        const result = await window.electronAPI.ravenSaveApiKeys(payload);
        if (result && result.success) {
          const restarted = result.restart && result.restart.restarted;
          if (msg) {
            const base = restarted
              ? 'API keys saved and Raven restarted with the new keys.'
              : 'API keys saved. Turn AI on or use Tools → Raven AI → Start Raven AI.';
            const warn = Array.isArray(result.warnings) && result.warnings.length ? ` Note: ${result.warnings.join(' ')}` : '';
            msg.textContent = base + warn + ' Try saying "Raven, can you hear me?"';
          }
          if (ttsInput) ttsInput.value = '';
          await refreshRavenSetupPanel();
          await applyAiDashboardVisibility();
        } else if (msg) {
          const which = result && result.field === 'tts' ? 'ElevenLabs key not saved: ' : '';
          msg.textContent = which + ((result && result.error) || 'Could not save API keys.');
        }
      });
    }

    const testTtsBtn = document.getElementById('raven-api-test-tts-btn');
    if (testTtsBtn) {
      testTtsBtn.addEventListener('click', async () => {
        if (!window.electronAPI || !window.electronAPI.ravenTestTtsKey) return;
        if (msg) msg.textContent = 'Testing ElevenLabs key…';
        const ttsInput = document.getElementById('raven-tts-api-key');
        const apiKey = ttsInput && ttsInput.value.trim() ? ttsInput.value.trim() : undefined;
        const result = await window.electronAPI.ravenTestTtsKey(apiKey ? { apiKey } : {});
        if (msg) {
          msg.textContent = result && result.ok
            ? `ElevenLabs key is valid.${result.warning ? ' ' + result.warning : ''}`
            : `ElevenLabs key test failed: ${(result && result.error) || 'unknown error'}`;
        }
      });
    }

    if (openBtn) {
      // Developer-only escape hatch; packaged users manage keys via the fields above.
      if (window.electronAPI && window.electronAPI.isDevBuild) openBtn.style.display = '';
      openBtn.addEventListener('click', () => {
        if (window.electronAPI && window.electronAPI.ravenOpenEnvFile) {
          window.electronAPI.ravenOpenEnvFile();
        }
      });
    }
  }

  async function promptAfterLicenseActivation() {
    const licensed = await getLicenseAi();
    if (!licensed) return;
    const setup = await window.electronAPI.ravenGetSetupStatus();
    if (setup && setup.configured) {
      await applyAiDashboardVisibility();
      return;
    }
    const go = window.confirm(
      'VirtualDeck Pro is active.\n\n' +
        'Raven AI needs your LLM key (AI provider section) and ElevenLabs for voice.\n\n' +
        'Open Preferences now to enter them?',
    );
    if (go && window.electronAPI && window.electronAPI.openPreferences) {
      window.electronAPI.openPreferences();
    }
  }

  async function initRavenSetupUi() {
    bindRavenPreferences();
    await refreshRavenSetupPanel();
    await applyAiDashboardVisibility();

    if (window.electronAPI && window.electronAPI.onOpenPreferences) {
      window.electronAPI.onOpenPreferences(() => {
        refreshRavenSetupPanel();
      });
    }
    if (window.electronAPI && window.electronAPI.onLicenseStatusChanged) {
      window.electronAPI.onLicenseStatusChanged(async () => {
        await refreshRavenSetupPanel();
        await applyAiDashboardVisibility();
      });
    }
  }

  window.refreshRavenSetupPanel = refreshRavenSetupPanel;

  window.vdRavenSetup = {
    initRavenSetupUi,
    refreshRavenSetupPanel,
    applyAiDashboardVisibility,
    promptAfterLicenseActivation,
  };

  document.addEventListener('DOMContentLoaded', () => {
    initRavenSetupUi().catch((err) => console.warn('[Raven setup UI]', err));
  });
})();
