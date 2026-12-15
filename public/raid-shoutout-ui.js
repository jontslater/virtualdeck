/**
 * Raid Shoutout deck button — dynamic faces, settings, raid picker, toasts.
 */
(function () {
  const DEFAULT_TEMPLATE =
    'Thanks for the raid {raider} with {viewers} viewers! Go show them some love, they were last streaming {game}: twitch.tv/{raider}';

  const THEMES = [
    { id: 'hype', label: 'Hype' },
    { id: 'wholesome', label: 'Wholesome' },
    { id: 'pirate', label: 'Pirate' },
    { id: 'sports', label: 'Sports Announcer' },
    { id: 'trailer', label: 'Movie Trailer' },
    { id: 'shakespeare', label: 'Shakespearean' },
    { id: 'noir', label: 'Noir Detective' },
    { id: 'sci-fi', label: 'Sci-Fi Captain' },
    { id: 'coach', label: 'Motivational Coach' },
    { id: 'minimal', label: 'Short & Sweet' },
    { id: 'custom', label: 'Custom style' },
  ];

  let state = { raids: [], newestUnshouted: null, unshoutedCount: 0 };
  const previews = new Map();

  function api(name) {
    return window.electronAPI && typeof window.electronAPI[name] === 'function'
      ? window.electronAPI[name].bind(window.electronAPI)
      : null;
  }

  function toast(msg, type) {
    if (typeof showCustomAlert === 'function') showCustomAlert(msg, type || 'info');
    else console.log('[Raid Shoutout]', msg);
  }

  function parseButton(card) {
    try {
      return card.dataset.soundData ? JSON.parse(card.dataset.soundData) : null;
    } catch {
      return null;
    }
  }

  function idleFaceText() {
    return 'Waiting for raid…';
  }

  function faceTextForState() {
    const n = state.newestUnshouted;
    if (!n) return idleFaceText();
    return `${n.displayName || n.login} · ${n.viewers} viewers`;
  }

  function updateRaidShoutoutCards() {
    document.querySelectorAll('.sound-card').forEach((card) => {
      const btn = parseButton(card);
      if (!btn || btn.type !== 'raid-shoutout') return;
      let sub = card.querySelector('.raid-shoutout-face');
      if (!sub) {
        sub = document.createElement('div');
        sub.className = 'raid-shoutout-face';
        sub.style.cssText =
          'font-size:11px;color:var(--text-secondary,#aaa);margin-top:4px;line-height:1.25;min-height:28px;';
        const nameEl = card.querySelector('.sound-name');
        if (nameEl && nameEl.parentNode) nameEl.parentNode.insertBefore(sub, nameEl.nextSibling);
        else card.appendChild(sub);
      }
      const prev = btn.id && previews.get(btn.id);
      if (prev && prev.text) {
        sub.innerHTML = `<strong style="color:#c4b5fd">Preview</strong><br>${escapeHtml(prev.text.slice(0, 120))}${prev.text.length > 120 ? '…' : ''}`;
        card.classList.add('raid-shoutout-previewing');
      } else {
        card.classList.remove('raid-shoutout-previewing');
        sub.textContent = faceTextForState();
      }
      const typeEl = card.querySelector('.sound-type');
      if (typeEl) typeEl.textContent = 'Raid SO';
    });
  }

  function escapeHtml(s) {
    return String(s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  }

  async function refreshState() {
    const getState = api('raidShoutoutGetState');
    if (!getState) return;
    const res = await getState();
    if (res && res.success && res.state) {
      state = res.state;
      updateRaidShoutoutCards();
    }
  }

  async function triggerRaidShoutout(button, opts) {
    const fn = api('raidShoutoutTrigger');
    if (!fn) return;
    if (
      (!opts || (!opts.action && !opts.targetLogin && !opts.shoutOutAll)) &&
      button.id &&
      previews.has(button.id)
    ) {
      opts = { ...(opts || {}), action: 'confirm' };
    }
    const res = await fn({
      buttonId: button.id || 'deck',
      buttonConfig: button,
      action: (opts && opts.action) || 'press',
      targetLogin: opts && opts.targetLogin,
      shoutOutAll: !!(opts && opts.shoutOutAll),
    });
    if (res && res.needsPro && window.vdLicense && window.vdLicense.showUpsell) {
      window.vdLicense.showUpsell(res.error);
      return res;
    }
    if (res && res.preview && button.id) {
      previews.set(button.id, { text: res.text, raid: res.raid });
      updateRaidShoutoutCards();
      toast('AI shoutout ready — press again to post, or long-press to cancel.', 'info');
    } else if (res && res.cancelled && button.id) {
      previews.delete(button.id);
      updateRaidShoutoutCards();
    } else if (res && res.success === false && res.error) {
      toast(res.error, 'error');
    } else if (res && res.posted) {
      if (button.id) previews.delete(button.id);
      updateRaidShoutoutCards();
      toast('Raid shoutout posted!', 'success');
    } else if (res && res.queued) {
      toast(`Queued ${res.queued} raid shoutout(s).`, 'info');
    } else if (res && res.success) {
      toast('Raid shoutout sent.', 'success');
    }
    return res;
  }

  function openRaidPicker(button) {
    let modal = document.getElementById('raid-shoutout-picker-modal');
    if (!modal) {
      modal = document.createElement('div');
      modal.id = 'raid-shoutout-picker-modal';
      modal.className = 'hidden';
      modal.innerHTML = `
        <div class="modal-content" style="max-width:420px">
          <h2>Raid shoutouts</h2>
          <p id="raid-shoutout-picker-hint" style="font-size:12px;color:var(--text-secondary)"></p>
          <ul id="raid-shoutout-picker-list" style="list-style:none;padding:0;margin:12px 0;max-height:240px;overflow:auto"></ul>
          <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:12px">
            <button type="button" class="form-button" id="raid-shoutout-shout-all">Shout out all</button>
            <button type="button" class="form-button" id="raid-shoutout-preview-cancel">Cancel AI preview</button>
            <button type="button" class="form-button" id="raid-shoutout-preview-post">Post AI preview</button>
            <button type="button" class="form-button" id="raid-shoutout-picker-close">Close</button>
          </div>
        </div>`;
      document.body.appendChild(modal);
      modal.addEventListener('click', (e) => {
        if (e.target === modal) modal.classList.add('hidden');
      });
      document.getElementById('raid-shoutout-picker-close').addEventListener('click', () => modal.classList.add('hidden'));
    }
    modal.classList.remove('hidden');
    const list = document.getElementById('raid-shoutout-picker-list');
    const hint = document.getElementById('raid-shoutout-picker-hint');
    const pending = (state.raids || []).filter((r) => !r.shoutedOut);
    hint.textContent = pending.length
      ? 'Pick a raider or shout out everyone (queued with spacing).'
      : 'No pending raids — use Test fake raid in button settings to demo.';

    list.innerHTML = '';
    pending.forEach((r) => {
      const li = document.createElement('li');
      li.style.cssText = 'padding:8px;border-bottom:1px solid var(--border-color,#333);cursor:pointer';
      li.textContent = `${r.displayName || r.login} — ${r.viewers} viewers`;
      li.addEventListener('click', async () => {
        modal.classList.add('hidden');
        await triggerRaidShoutout(button, { targetLogin: r.login });
      });
      list.appendChild(li);
    });

    document.getElementById('raid-shoutout-shout-all').onclick = async () => {
      modal.classList.add('hidden');
      await triggerRaidShoutout(button, { shoutOutAll: true });
    };
    document.getElementById('raid-shoutout-preview-cancel').onclick = async () => {
      modal.classList.add('hidden');
      await triggerRaidShoutout(button, { action: 'cancel' });
    };
    document.getElementById('raid-shoutout-preview-post').onclick = async () => {
      modal.classList.add('hidden');
      await triggerRaidShoutout(button, { action: 'confirm' });
    };
  }

  function attachLongPress(card, button) {
    if (card._vdRaidSoLp) return;
    card._vdRaidSoLp = true;
    let timer = null;
    card.addEventListener('pointerdown', (e) => {
      if (isDragMode) return;
      if (e.target.classList.contains('edit-button') || e.target.classList.contains('delete-x-button')) return;
      timer = setTimeout(() => {
        timer = null;
        openRaidPicker(button);
      }, 550);
    });
    const clear = () => {
      if (timer) {
        clearTimeout(timer);
        timer = null;
      }
    };
    card.addEventListener('pointerup', clear);
    card.addEventListener('pointerleave', clear);
    card.addEventListener('pointercancel', clear);
  }

  function hideRaidShoutoutSection() {
    const section = document.getElementById('raid-shoutout-section');
    if (section) {
      section.classList.add('hidden');
      section.style.display = 'none';
    }
  }

  function showRaidShoutoutSection(existingButton) {
    const section = document.getElementById('raid-shoutout-section');
    if (!section) return;
    section.classList.remove('hidden');
    section.style.display = '';
    const tpl = document.getElementById('raid-shoutout-template');
    const nativeEl = document.getElementById('raid-shoutout-native');
    const chatEl = document.getElementById('raid-shoutout-chat');
    const aiEl = document.getElementById('raid-shoutout-use-ai');
    const themeEl = document.getElementById('raid-shoutout-ai-theme');
    const customEl = document.getElementById('raid-shoutout-ai-custom');
    const lenEl = document.getElementById('raid-shoutout-ai-length');
    const scopeNote = document.getElementById('raid-shoutout-scope-note');
    if (tpl) tpl.value = (existingButton && existingButton.raidShoutoutTemplate) || DEFAULT_TEMPLATE;
    if (nativeEl) nativeEl.checked = !existingButton || existingButton.nativeShoutout !== false;
    if (chatEl) chatEl.checked = !existingButton || existingButton.chatMessage !== false;
    if (aiEl) aiEl.checked = !!(existingButton && existingButton.useAiShoutout);
    if (themeEl) themeEl.value = (existingButton && existingButton.aiTheme) || 'hype';
    if (customEl) customEl.value = (existingButton && existingButton.aiCustomStyle) || '';
    if (lenEl) lenEl.value = (existingButton && existingButton.aiLength) || 'medium';
    syncAiFields();
    if (aiEl && window.vdLicense && typeof window.vdLicense.refreshLicenseStatus === 'function') {
      window.vdLicense.refreshLicenseStatus().then((status) => {
        const pro = !!(status && status.aiAssistant);
        aiEl.disabled = !pro;
        if (!pro) aiEl.checked = false;
        syncAiFields();
      });
    }
    if (scopeNote && api('checkTwitchRaidShoutoutScope')) {
      api('checkTwitchRaidShoutoutScope')().then((s) => {
        if (!s || s.hasRaidShoutoutScopes) {
          scopeNote.textContent = '';
          return;
        }
        scopeNote.innerHTML =
          'Reconnect Twitch to grant <code>moderator:manage:shoutouts</code> and <code>user:write:chat</code>.';
      });
    }
  }

  function syncAiFields() {
    const aiEl = document.getElementById('raid-shoutout-use-ai');
    const block = document.getElementById('raid-shoutout-ai-fields');
    const themeEl = document.getElementById('raid-shoutout-ai-theme');
    const customWrap = document.getElementById('raid-shoutout-ai-custom-wrap');
    if (block) block.style.display = aiEl && aiEl.checked ? '' : 'none';
    if (customWrap) customWrap.style.display = themeEl && themeEl.value === 'custom' ? '' : 'none';
  }

  function populateThemeSelect() {
    const themeEl = document.getElementById('raid-shoutout-ai-theme');
    if (!themeEl || themeEl.options.length > 1) return;
    THEMES.forEach((t) => {
      const o = document.createElement('option');
      o.value = t.id;
      o.textContent = t.label;
      themeEl.appendChild(o);
    });
  }

  function readRaidShoutoutForm() {
    return {
      raidShoutoutTemplate: (document.getElementById('raid-shoutout-template') || {}).value || DEFAULT_TEMPLATE,
      nativeShoutout: !!(document.getElementById('raid-shoutout-native') || {}).checked,
      chatMessage: !!(document.getElementById('raid-shoutout-chat') || {}).checked,
      useAiShoutout: !!(document.getElementById('raid-shoutout-use-ai') || {}).checked,
      aiTheme: (document.getElementById('raid-shoutout-ai-theme') || {}).value || 'hype',
      aiCustomStyle: (document.getElementById('raid-shoutout-ai-custom') || {}).value || '',
      aiLength: (document.getElementById('raid-shoutout-ai-length') || {}).value || 'medium',
    };
  }

  function openRaidShoutoutForm() {
    const settingsForm = document.getElementById('settings-form');
    if (!settingsForm) return;
    settingsForm.reset();
    populateThemeSelect();
    const typeInput = document.getElementById('type-input');
    if (typeInput) typeInput.value = 'raid-shoutout';
    delete settingsForm.dataset.editingIndex;
    delete settingsForm.dataset.editingId;
    const audioFileSection = document.getElementById('audio-file-section');
    const appFileSection = document.getElementById('app-file-section');
    const fileInput = document.getElementById('file-input');
    const appFileInput = document.getElementById('app-file-input');
    // Hidden required file inputs block native form submit for non-file button types.
    if (fileInput) {
      fileInput.required = false;
      fileInput.value = '';
    }
    if (appFileInput) {
      appFileInput.required = false;
      appFileInput.value = '';
    }
    if (typeof hideMeldSceneSection === 'function') hideMeldSceneSection();
    if (typeof hideRunAdSection === 'function') hideRunAdSection();
    if (typeof hideSpeakTtsSection === 'function') hideSpeakTtsSection();
    hideRaidShoutoutSection();
    showRaidShoutoutSection(null);
    if (audioFileSection) audioFileSection.style.display = 'none';
    if (appFileSection) appFileSection.style.display = 'none';
    document.getElementById('settings-modal-title').textContent = 'Add Raid Shoutout Button';
    document.getElementById('settings-modal').classList.remove('hidden');
    if (window.electronAPI && window.electronAPI.disableHotkeys) window.electronAPI.disableHotkeys();
  }

  function init() {
    populateThemeSelect();
    const aiEl = document.getElementById('raid-shoutout-use-ai');
    const themeEl = document.getElementById('raid-shoutout-ai-theme');
    if (aiEl) aiEl.addEventListener('change', syncAiFields);
    if (themeEl) themeEl.addEventListener('change', syncAiFields);
    const testBtn = document.getElementById('raid-shoutout-test-fake');
    if (testBtn) {
      testBtn.addEventListener('click', async () => {
        const fake = api('raidShoutoutFakeRaid');
        if (!fake) return;
        const r = await fake();
        if (r && r.success) toast('Fake raid added to the session queue.', 'success');
        else toast((r && r.error) || 'Failed', 'error');
      });
    }
    if (window.electronAPI) {
      if (window.electronAPI.onRaidShoutoutState) {
        window.electronAPI.onRaidShoutoutState((payload) => {
          state = payload || state;
          updateRaidShoutoutCards();
        });
      }
      if (window.electronAPI.onRaidShoutoutPreview) {
        window.electronAPI.onRaidShoutoutPreview((p) => {
          if (p && p.buttonId) previews.set(p.buttonId, { text: p.text, raid: p.raid });
          updateRaidShoutoutCards();
        });
      }
      if (window.electronAPI.onRaidShoutoutToast) {
        window.electronAPI.onRaidShoutoutToast((p) => toast((p && p.message) || '', 'info'));
      }
      if (window.electronAPI.onRefreshUI) {
        window.electronAPI.onRefreshUI(() => {
          setTimeout(() => {
            updateRaidShoutoutCards();
            document.querySelectorAll('.sound-card').forEach((card) => {
              const btn = parseButton(card);
              if (btn && btn.type === 'raid-shoutout') attachLongPress(card, btn);
            });
          }, 50);
        });
      }
    }
    refreshState();
  }

  window.vdRaidShoutout = {
    hideRaidShoutoutSection,
    showRaidShoutoutSection,
    openRaidShoutoutForm,
    readRaidShoutoutForm,
    triggerRaidShoutout,
    updateRaidShoutoutCards,
    attachLongPress,
    DEFAULT_TEMPLATE,
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();