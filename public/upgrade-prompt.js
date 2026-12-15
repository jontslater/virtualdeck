/**
 * Reusable VirtualDeck Pro upgrade prompts — inline banners and moment-of-need toasts.
 * Never shown while Twitch reports the channel is live; dismissible for the session.
 */
(function (global) {
  const SESSION_PREFIX = 'vd-upgrade-dismiss:';
  const AI_API_KEY_HELP_URL = 'https://virtualdeck.app/help/ai-api-key';
  const TOAST_HOST_ID = 'vd-upgrade-toast-host';

  const streamCache = { at: 0, live: false, pending: null };
  const STREAM_CACHE_MS = 20000;

  const COPY = {
    buttonCap: {
      id: 'button-cap',
      headline: 'Want more buttons?',
      benefit: 'Upgrade to Pro for unlimited soundboard buttons and hotkeys ($25 one-time).',
    },
    buttonBlocked: {
      id: 'button-cap-action',
      headline: 'Want more buttons?',
      benefit: 'Upgrade to Pro to add more than 15 active buttons.',
    },
    buttonLocked: {
      id: 'button-locked',
      headline: 'This button is saved on Free',
      benefit: 'Upgrade to Pro to trigger, edit, and hotkey buttons beyond your first 15 slots.',
    },
    macroCap: {
      id: 'macro-cap',
      headline: 'Want more macros?',
      benefit: 'Upgrade to Pro for unlimited macros and Raven voice ($25 one-time).',
    },
    macroBlocked: {
      id: 'macro-cap-action',
      headline: 'Want more macros?',
      benefit: 'Upgrade to Pro to run more than 5 active macros.',
    },
    macroLocked: {
      id: 'macro-locked',
      headline: 'This macro is locked on Free',
      benefit: 'Upgrade to Pro to run and edit macros beyond your first five.',
    },
    ravenPro: {
      id: 'raven-pro',
      headline: 'Raven voice needs VirtualDeck Pro',
      benefit: 'One-time Pro unlocks Raven AI. You still bring your own API keys for chat and voice.',
      variant: 'ai',
    },
    aiPro: {
      id: 'ai-pro',
      headline: 'AI features need VirtualDeck Pro',
      benefit: 'Unlock Raven and unlimited deck limits with a one-time Pro license.',
      variant: 'ai',
    },
  };

  function isDismissed(id) {
    if (!id) return false;
    try {
      return sessionStorage.getItem(SESSION_PREFIX + id) === '1';
    } catch (e) {
      return false;
    }
  }

  function dismissForSession(id) {
    if (!id) return;
    try {
      sessionStorage.setItem(SESSION_PREFIX + id, '1');
    } catch (e) {
      // ignore
    }
  }

  function isLicensedFromCache() {
    try {
      if (global.vdLicense && global.vdLicense.getCachedDeckEntitlements) {
        const deck = global.vdLicense.getCachedDeckEntitlements();
        if (deck && (deck.licensed || deck.aiAssistant)) return true;
      }
    } catch (e) {
      // ignore
    }
    return false;
  }

  async function isStreamLive() {
    const now = Date.now();
    if (now - streamCache.at < STREAM_CACHE_MS) return streamCache.live;
    if (streamCache.pending) return streamCache.pending;
    streamCache.pending = (async () => {
      let live = false;
      try {
        if (global.electronAPI && typeof global.electronAPI.isStreamLive === 'function') {
          live = !!(await global.electronAPI.isStreamLive());
        }
      } catch (e) {
        live = false;
      }
      streamCache.at = Date.now();
      streamCache.live = live;
      streamCache.pending = null;
      return live;
    })();
    return streamCache.pending;
  }

  async function shouldShowPrompt(opts) {
    const options = opts || {};
    if (options.skipIfLicensed !== false && isLicensedFromCache()) return false;
    if (options.id && isDismissed(options.id)) return false;
    if (await isStreamLive()) return false;
    return true;
  }

  async function openUpgrade() {
    if (global.electronAPI && typeof global.electronAPI.licenseOpenPurchaseUrl === 'function') {
      const result = await global.electronAPI.licenseOpenPurchaseUrl();
      if (result && !result.success && result.error && typeof global.showCustomAlert === 'function') {
        global.showCustomAlert(result.error, 'info');
      }
      return;
    }
    if (global.electronAPI && typeof global.electronAPI.openPreferences === 'function') {
      global.electronAPI.openPreferences();
      return;
    }
    if (typeof global.showCustomAlert === 'function') {
      global.showCustomAlert('Open Preferences → License to get VirtualDeck Pro.', 'info');
    }
  }

  function ensureToastHost() {
    let host = document.getElementById(TOAST_HOST_ID);
    if (!host) {
      host = document.createElement('div');
      host.id = TOAST_HOST_ID;
      host.className = 'vd-upgrade-toast-host';
      host.setAttribute('aria-live', 'polite');
      document.body.appendChild(host);
    }
    return host;
  }

  function buildFootnote(variant) {
    if (variant !== 'ai') return null;
    const p = document.createElement('p');
    p.className = 'vd-upgrade-prompt-footnote';
    p.textContent =
      'AI features use your own API key (OpenAI, Claude, or Grok). A ChatGPT, Claude, or Grok subscription is not an API key. ';
    const link = document.createElement('a');
    link.href = AI_API_KEY_HELP_URL;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.textContent = 'How to get an API key';
    p.appendChild(link);
    return p;
  }

  function createPromptElement(options) {
    const el = document.createElement('aside');
    el.className = 'vd-upgrade-prompt';
    if (options.variant === 'ai') el.classList.add('vd-upgrade-prompt--ai');
    el.setAttribute('role', 'note');
    if (options.id) el.dataset.vdUpgradeId = options.id;

    const body = document.createElement('div');
    body.className = 'vd-upgrade-prompt-body';

    const h = document.createElement('p');
    h.className = 'vd-upgrade-prompt-headline';
    h.textContent = options.headline || 'Upgrade to Pro';
    body.appendChild(h);

    if (options.benefit) {
      const b = document.createElement('p');
      b.className = 'vd-upgrade-prompt-benefit';
      b.textContent = options.benefit;
      body.appendChild(b);
    }

    const footnote = buildFootnote(options.variant);
    if (footnote) body.appendChild(footnote);

    el.appendChild(body);

    const actions = document.createElement('div');
    actions.className = 'vd-upgrade-prompt-actions';

    const upgradeBtn = document.createElement('button');
    upgradeBtn.type = 'button';
    upgradeBtn.className = 'vd-upgrade-prompt-btn go-pro-btn';
    upgradeBtn.textContent = 'Upgrade';
    upgradeBtn.addEventListener('click', () => {
      openUpgrade();
    });
    actions.appendChild(upgradeBtn);

    if (options.dismissible !== false) {
      const dismissBtn = document.createElement('button');
      dismissBtn.type = 'button';
      dismissBtn.className = 'vd-upgrade-prompt-dismiss';
      dismissBtn.textContent = 'Not now';
      dismissBtn.title = 'Hide for this session';
      dismissBtn.addEventListener('click', () => {
        if (options.id) dismissForSession(options.id);
        el.remove();
      });
      actions.appendChild(dismissBtn);
    }

    el.appendChild(actions);
    return el;
  }

  function findMount(mount) {
    if (!mount) return null;
    if (typeof mount === 'string') return document.querySelector(mount);
    if (mount.nodeType === 1) return mount;
    return null;
  }

  function clearMountPrompt(mountEl, id) {
    if (!mountEl) return;
    const existing = mountEl.querySelector(
      id ? `[data-vd-upgrade-id="${id}"]` : '.vd-upgrade-prompt',
    );
    if (existing) existing.remove();
  }

  /**
   * Render an inline upgrade prompt into a container (replaces same id in that container).
   */
  async function renderInline(opts) {
    const options = { dismissible: true, ...opts };
    if (!(await shouldShowPrompt(options))) {
      const mountEl = findMount(options.mount);
      if (mountEl && options.id) clearMountPrompt(mountEl, options.id);
      return null;
    }
    const mountEl = findMount(options.mount);
    if (!mountEl) return null;
    clearMountPrompt(mountEl, options.id);
    const el = createPromptElement(options);
    mountEl.appendChild(el);
    return el;
  }

  /**
   * Moment-of-need toast (non-blocking). Falls back to silent skip while live.
   */
  async function showToast(opts) {
    const options = { dismissible: true, durationMs: 12000, ...opts };
    if (!(await shouldShowPrompt(options))) return null;
    const host = ensureToastHost();
    const el = createPromptElement({ ...options, mountClass: 'vd-upgrade-prompt--toast' });
    el.classList.add('vd-upgrade-prompt--toast');
    host.appendChild(el);
    const ms = options.durationMs;
    if (ms > 0) {
      setTimeout(() => {
        if (el.parentNode) el.remove();
      }, ms);
    }
    return el;
  }

  function mergePreset(presetKey, overrides) {
    const base = COPY[presetKey] || {};
    return { ...base, ...overrides };
  }

  async function promptAtMoment(presetKey, overrides) {
    const options = mergePreset(presetKey, { ...overrides, dismissible: true });
    return showToast(options);
  }

  async function syncButtonCapBanner() {
    const mount = '#vd-upgrade-button-cap-mount';
    const mountEl = findMount(mount);
    if (!mountEl) return;
    if (isLicensedFromCache()) {
      mountEl.innerHTML = '';
      return;
    }
    const canAdd =
      global.vdLicense && typeof global.vdLicense.canAddButton === 'function'
        ? global.vdLicense.canAddButton()
        : true;
    if (canAdd) {
      mountEl.innerHTML = '';
      return;
    }
    const deck = global.vdLicense && global.vdLicense.getCachedDeckEntitlements
      ? global.vdLicense.getCachedDeckEntitlements()
      : null;
    const max = (deck && deck.maxActiveButtons) || 15;
    await renderInline(
      mergePreset('buttonCap', {
        mount,
        benefit: `You've reached ${max} active buttons on Free. Upgrade to Pro for unlimited slots.`,
      }),
    );
  }

  async function syncMacroCapBanner() {
    const mount = '#vd-upgrade-macro-cap-mount';
    const mountEl = findMount(mount);
    if (!mountEl) return;
    if (isLicensedFromCache()) {
      mountEl.innerHTML = '';
      return;
    }
    const canAdd =
      global.vdLicense && typeof global.vdLicense.canAddMacro === 'function'
        ? global.vdLicense.canAddMacro()
        : true;
    if (canAdd) {
      mountEl.innerHTML = '';
      return;
    }
    const deck = global.vdLicense && global.vdLicense.getCachedDeckEntitlements
      ? global.vdLicense.getCachedDeckEntitlements()
      : null;
    const max = (deck && deck.maxActiveMacros) || 5;
    await renderInline(
      mergePreset('macroCap', {
        mount,
        benefit: `You've reached ${max} active macros on Free. Upgrade to Pro for unlimited macros and Raven voice.`,
      }),
    );
  }

  async function showLicenseUpsell(message, presetKey) {
    if (presetKey && COPY[presetKey]) {
      return promptAtMoment(presetKey);
    }
    if (message && COPY.buttonCap.headline && message.toLowerCase().includes('button')) {
      return promptAtMoment('buttonBlocked', { benefit: message });
    }
    if (message && message.toLowerCase().includes('macro')) {
      return promptAtMoment('macroBlocked', { benefit: message });
    }
    if (message && /raven|ai assistant|api key/i.test(message)) {
      return promptAtMoment('ravenPro', { benefit: message });
    }
    return showToast({
      id: 'license-generic',
      headline: 'Upgrade to VirtualDeck Pro',
      benefit: message || 'Unlock unlimited buttons, macros, and Raven AI.',
    });
  }

  global.vdUpgradePrompt = {
    AI_API_KEY_HELP_URL,
    COPY,
    isStreamLive,
    isDismissed,
    dismissForSession,
    openUpgrade,
    renderInline,
    showToast,
    promptAtMoment,
    mergePreset,
    syncButtonCapBanner,
    syncMacroCapBanner,
    showLicenseUpsell,
    createPromptElement,
  };
})(window);