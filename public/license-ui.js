/**
 * License UI — reads entitlements from main process only (no client-side bypass).
 */
(function () {
  let cachedDeck = null;
  let cachedStatus = null;

  async function refreshLicenseStatus() {
    if (!window.electronAPI || typeof window.electronAPI.licenseGetStatus !== 'function') {
      return null;
    }
    cachedStatus = await window.electronAPI.licenseGetStatus();
    return cachedStatus;
  }

  async function refreshDeckEntitlements() {
    if (!window.electronAPI || typeof window.electronAPI.licenseGetDeckEntitlements !== 'function') {
      return null;
    }
    cachedDeck = await window.electronAPI.licenseGetDeckEntitlements();
    return cachedDeck;
  }

  function getCachedDeckEntitlements() {
    return cachedDeck;
  }

  function isButtonLocked(buttonId) {
    if (!buttonId || !cachedDeck) return false;
    if (cachedStatus && (cachedStatus.licensed || cachedStatus.unlimitedButtons)) return false;
    if (cachedDeck.licensed || cachedDeck.unlimitedButtons) return false;
    const locked = cachedDeck.lockedButtonIds || [];
    return locked.includes(buttonId);
  }

  function canAddButton() {
    if (!cachedDeck) return true;
    return cachedDeck.canAddButton !== false;
  }

  function isMacroLocked(macroId) {
    if (!macroId || !cachedDeck) return false;
    if (cachedStatus && (cachedStatus.licensed || cachedStatus.unlimitedMacros)) return false;
    if (cachedDeck.licensed || cachedDeck.unlimitedMacros) return false;
    const locked = cachedDeck.lockedMacroIds || [];
    return locked.includes(macroId);
  }

  function canAddMacro() {
    if (!cachedDeck) return true;
    return cachedDeck.canAddMacro !== false;
  }

  function getMacroUsageLabel() {
    if (!cachedDeck || cachedDeck.unlimitedMacros || cachedDeck.maxActiveMacros == null) return '';
    const count = cachedDeck.macroCount || 0;
    const max = cachedDeck.maxActiveMacros;
    return `${count}/${max}`;
  }

  function showUpsell(message, presetKey) {
    if (window.vdUpgradePrompt && typeof window.vdUpgradePrompt.showLicenseUpsell === 'function') {
      window.vdUpgradePrompt.showLicenseUpsell(message, presetKey);
      return;
    }
    const text =
      message ||
      'VirtualDeck Pro unlocks the AI assistant and unlimited buttons. Open Preferences → License to activate your key.';
    if (typeof showCustomAlert === 'function') {
      showCustomAlert(text, 'info');
    } else {
      alert(text);
    }
  }

  function showLicenseFeedback(message, type) {
    const text = String(message || '').trim();
    if (!text) return;
    if (typeof showCustomAlert === 'function') {
      showCustomAlert(text, type || 'info');
      return;
    }
    alert(text);
  }

  function proUnlockSummary(status) {
    const bits = [];
    if (status && status.aiAssistant) bits.push('Raven AI');
    bits.push('unlimited deck buttons');
    bits.push('unlimited macros');
    bits.push('custom goal widget imports');
    return bits.join(', ');
  }

  async function refreshUpgradeBanners() {
    if (!window.vdUpgradePrompt) return;
    if (typeof window.vdUpgradePrompt.syncButtonCapBanner === 'function') {
      await window.vdUpgradePrompt.syncButtonCapBanner();
    }
    if (typeof window.vdUpgradePrompt.syncMacroCapBanner === 'function') {
      await window.vdUpgradePrompt.syncMacroCapBanner();
    }
  }

  function setHeaderControlVisible(el, show) {
    if (!el) return;
    el.classList.toggle('hidden', !show);
    if (show) {
      el.removeAttribute('hidden');
      el.setAttribute('aria-hidden', 'false');
    } else {
      el.setAttribute('hidden', '');
      el.setAttribute('aria-hidden', 'true');
    }
  }

  function updateProBadges(status) {
    const showPro = !!(status && status.showProBadge);
    const showGoPro = !showPro && !!(status && status.purchaseUrl);
    const headerBadge = document.getElementById('header-pro-badge');
    const goProBtn = document.getElementById('header-go-pro-btn');
    const licenseBadge = document.getElementById('license-pro-badge');
    setHeaderControlVisible(headerBadge, showPro);
    setHeaderControlVisible(goProBtn, showGoPro);
    [licenseBadge].forEach((el) => {
      setHeaderControlVisible(el, showPro);
    });
    // Menu PRO chips: show on gated items when the user does not have that entitlement
    const hasAi = !!(status && status.aiAssistant);
    document.querySelectorAll('[data-pro-gate="aiAssistant"] .menu-pro-badge').forEach((badge) => {
      if (hasAi) badge.setAttribute('hidden', '');
      else badge.removeAttribute('hidden');
    });
  }

  function bindHeaderGoPro() {
    const goProBtn = document.getElementById('header-go-pro-btn');
    if (!goProBtn || goProBtn.dataset.bound === '1') return;
    goProBtn.dataset.bound = '1';
    goProBtn.addEventListener('click', async () => {
      if (!window.electronAPI || typeof window.electronAPI.licenseOpenPurchaseUrl !== 'function') {
        showUpsell('Open Settings → Preferences → License to get VirtualDeck Pro.');
        return;
      }
      const result = await window.electronAPI.licenseOpenPurchaseUrl();
      if (result && !result.success && result.error) {
        showUpsell(result.error);
      }
    });
  }

  function paintLicensePreferences(status) {
    updateProBadges(status);
    const msg = document.getElementById('license-status-message');
    const purchase = document.getElementById('license-purchase-link');
    const keyInput = document.getElementById('license-key-input');
    if (msg && status) {
      const label = status.licensed ? 'Licensed' : 'Free plan';
      const saved = status.hasLicenseKey ? ' Saved on this PC.' : '';
      msg.textContent = `${label} —${saved} ${status.message || ''}`.replace(/\s+/g, ' ').trim();
      msg.classList.toggle('license-status-licensed', !!status.licensed);
      msg.classList.toggle('license-status-free', !status.licensed);
    }
    if (keyInput) {
      keyInput.value = '';
      keyInput.placeholder = status && status.hasLicenseKey
        ? 'Saved on this PC — enter a new key only to replace it'
        : 'XXXX-XXXX-XXXX-XXXX';
    }
    if (purchase && status && status.purchaseUrl) {
      purchase.href = status.purchaseUrl;
    }
  }

  async function loadLicensePreferencesPanel() {
    const status = await refreshLicenseStatus();
    paintLicensePreferences(status);
  }

  function bindLicensePreferences() {
    const activateBtn = document.getElementById('license-activate-btn');
    const deactivateBtn = document.getElementById('license-deactivate-btn');
    const revalidateBtn = document.getElementById('license-revalidate-btn');
    const keyInput = document.getElementById('license-key-input');
    const keyToggle = document.getElementById('license-key-toggle-visibility');

    if (keyToggle && keyInput) {
      keyToggle.addEventListener('click', () => {
        const showing = keyInput.type === 'text';
        keyInput.type = showing ? 'password' : 'text';
        keyToggle.textContent = showing ? 'Show' : 'Hide';
      });
    }

    if (activateBtn) {
      activateBtn.addEventListener('click', async () => {
        const key = keyInput ? keyInput.value.trim() : '';
        if (!key) {
          showLicenseFeedback('Enter your license key first.', 'error');
          return;
        }
        activateBtn.disabled = true;
        try {
          const result = await window.electronAPI.licenseActivate(key);
          if (result && result.success) {
            await refreshLicenseStatus();
            await refreshDeckEntitlements();
            const status = result.status || cachedStatus;
            paintLicensePreferences(status);
            if (window.vdRavenSetup && typeof window.vdRavenSetup.promptAfterLicenseActivation === 'function') {
              await window.vdRavenSetup.promptAfterLicenseActivation();
            }
            if (window.vdRavenSetup && typeof window.vdRavenSetup.applyAiDashboardVisibility === 'function') {
              await window.vdRavenSetup.applyAiDashboardVisibility();
            }
            await refreshUpgradeBanners();
            showLicenseFeedback(
              `Pro activated — unlocked: ${proUnlockSummary(status)}. Thank you for supporting VirtualDeck!`,
              'success',
            );
          } else {
            showLicenseFeedback((result && result.error) || 'Activation failed.', 'error');
          }
        } catch (err) {
          showLicenseFeedback((err && err.message) || 'Activation failed.', 'error');
        } finally {
          activateBtn.disabled = false;
        }
      });
    }

    if (deactivateBtn) {
      deactivateBtn.addEventListener('click', async () => {
        deactivateBtn.disabled = true;
        try {
          const result = await window.electronAPI.licenseDeactivate();
          if (result && result.success) {
            await refreshLicenseStatus();
            await refreshDeckEntitlements();
            paintLicensePreferences(result.status || cachedStatus);
            if (window.vdRavenSetup && typeof window.vdRavenSetup.applyAiDashboardVisibility === 'function') {
              await window.vdRavenSetup.applyAiDashboardVisibility();
            }
            await refreshUpgradeBanners();
            showLicenseFeedback('License deactivated on this PC. You are on the Free plan.', 'info');
          } else {
            showLicenseFeedback((result && result.error) || 'Deactivate failed.', 'error');
          }
        } catch (err) {
          showLicenseFeedback((err && err.message) || 'Deactivate failed.', 'error');
        } finally {
          deactivateBtn.disabled = false;
        }
      });
    }

    if (revalidateBtn) {
      revalidateBtn.addEventListener('click', async () => {
        revalidateBtn.disabled = true;
        try {
          const result = await window.electronAPI.licenseRevalidate();
          await refreshLicenseStatus();
          await refreshDeckEntitlements();
          const status = (result && result.status) || cachedStatus;
          paintLicensePreferences(status);
          await refreshUpgradeBanners();
          if (result && result.skipped) {
            showLicenseFeedback('No license key saved on this PC to re-check.', 'info');
          } else if (status && status.licensed) {
            showLicenseFeedback(
              `License OK — Pro is active (${proUnlockSummary(status)}).`,
              'success',
            );
          } else {
            const reason =
              (status && status.message) ||
              (result && result.error) ||
              'License check failed. Enter a valid key or try again.';
            showLicenseFeedback(reason, 'error');
          }
        } catch (err) {
          showLicenseFeedback((err && err.message) || 'License re-check failed.', 'error');
        } finally {
          revalidateBtn.disabled = false;
        }
      });
    }
  }

  function applyLockedStylesToCard(card, button) {
    if (!card || !button || !button.id) return;
    if (!isButtonLocked(button.id)) return;
    card.classList.add('sound-card-locked');
    card.title =
      'Locked on the free plan (beyond 15 active slots). Upgrade in Preferences → License — your button is saved.';
    const editBtn = card.querySelector('.edit-button');
    if (editBtn) {
      editBtn.disabled = true;
      editBtn.title = 'Upgrade to VirtualDeck Pro to edit this button';
    }
    const hotkeyEl = card.querySelector('.sound-hotkey');
    if (hotkeyEl) {
      hotkeyEl.textContent = 'Locked — Pro required';
    }
  }

  async function initLicenseUi() {
    bindHeaderGoPro();
    await refreshLicenseStatus();
    await refreshDeckEntitlements();
    paintLicensePreferences(cachedStatus);
    bindLicensePreferences();

    if (window.electronAPI && typeof window.electronAPI.onLicenseStatusChanged === 'function') {
      window.electronAPI.onLicenseStatusChanged(async (status) => {
        const stats = document.getElementById('twitch-stats-container');
        const keepStats = !!(stats && !stats.classList.contains('hidden'));
        if (status && typeof status === 'object') {
          cachedStatus = status;
        } else {
          await refreshLicenseStatus();
        }
        await refreshDeckEntitlements();
        paintLicensePreferences(cachedStatus);
        if (typeof loadButtons === 'function') await loadButtons();
        if (window.macroUI && typeof window.macroUI.loadMacros === 'function') {
          window.macroUI.loadMacros().catch(() => {});
        }
        await refreshUpgradeBanners();
        if (keepStats && stats) stats.classList.remove('hidden');
      });
    }
    if (window.electronAPI && typeof window.electronAPI.onLicenseUpsell === 'function') {
      window.electronAPI.onLicenseUpsell((_event, payload) => {
        showUpsell(payload && payload.message);
      });
    }

    await refreshUpgradeBanners();

    const openPrefs = window.electronAPI && window.electronAPI.onOpenPreferences;
    if (typeof openPrefs === 'function') {
      window.electronAPI.onOpenPreferences(() => {
        loadLicensePreferencesPanel();
      });
    }
  }

  window.vdLicense = {
    initLicenseUi,
    refreshDeckEntitlements,
    refreshLicenseStatus,
    getCachedDeckEntitlements,
    isButtonLocked,
    canAddButton,
    isMacroLocked,
    canAddMacro,
    getMacroUsageLabel,
    applyLockedStylesToCard,
    loadLicensePreferencesPanel,
    showUpsell,
    showLicenseFeedback,
    refreshUpgradeBanners,
  };

  document.addEventListener('DOMContentLoaded', () => {
    initLicenseUi().catch((err) => console.warn('[License UI]', err));
  });
})();
