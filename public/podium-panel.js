/**
 * Tools → Podium Channel Points (First / Second / Third).
 */
(function () {
  let state = { config: null, oauth: null };

  function $(id) {
    return document.getElementById(id);
  }

  function api(name) {
    return window.electronAPI && window.electronAPI[name];
  }

  function defaultConfig() {
    return {
      enabled: true,
      rewardLinked: false,
      rewardId: '',
      spotCount: 3,
      spotTitles: ['First', 'Second', 'Third'],
      chatMessages: ['{user} takes {place}!', '{user} takes {place}!', '{user} takes {place}!'],
      cost: 500,
      sendChat: true,
      deckTriggerLabel: '',
      triggerChannelPointsAlert: false,
      currentSpotIndex: 0,
      winners: [],
    };
  }

  async function refreshFromMain() {
    if (api('getPodiumConfig')) {
      state.config = await api('getPodiumConfig')();
    } else {
      state.config = defaultConfig();
    }
    if (api('getPodiumOAuthStatus')) {
      state.oauth = await api('getPodiumOAuthStatus')();
      if (state.oauth && state.oauth.config) state.config = state.oauth.config;
    }
    render();
  }

  function readSpotCount() {
    const n = Number($('podium-spot-count')?.value);
    if (!Number.isFinite(n)) return 3;
    return Math.min(5, Math.max(2, Math.floor(n)));
  }

  function buildSpotFields() {
    const wrap = $('podium-spot-fields');
    if (!wrap) return;
    const count = readSpotCount();
    wrap.innerHTML = '';
    const cfg = state.config || defaultConfig();
    for (let i = 0; i < count; i += 1) {
      const block = document.createElement('div');
      block.style.marginBottom = '12px';
      block.style.padding = '10px';
      block.style.background = 'var(--bg-secondary)';
      block.style.borderRadius = '6px';
      const titleVal = (cfg.spotTitles && cfg.spotTitles[i]) || ['First', 'Second', 'Third'][i] || `Spot ${i + 1}`;
      const msgVal =
        (cfg.chatMessages && cfg.chatMessages[i]) || '{user} takes {place}!';
      block.innerHTML = `
        <strong>Spot ${i + 1}</strong>
        <label for="podium-spot-title-${i}" style="display:block;margin-top:8px;">Reward title on Twitch</label>
        <input type="text" id="podium-spot-title-${i}" value="${titleVal.replace(/"/g, '&quot;')}" style="width:100%;" />
        <label for="podium-spot-chat-${i}" style="display:block;margin-top:8px;">Chat announcement</label>
        <textarea id="podium-spot-chat-${i}" rows="2" style="width:100%;resize:vertical;">${msgVal.replace(/</g, '&lt;')}</textarea>
      `;
      wrap.appendChild(block);
    }
  }

  function readFormIntoPartial() {
    const count = readSpotCount();
    const spotTitles = [];
    const chatMessages = [];
    for (let i = 0; i < count; i += 1) {
      spotTitles.push(($(`podium-spot-title-${i}`)?.value || '').trim() || `Spot ${i + 1}`);
      chatMessages.push($(`podium-spot-chat-${i}`)?.value ?? '');
    }
    return {
      enabled: $('podium-enabled')?.checked !== false,
      spotCount: count,
      spotTitles,
      chatMessages,
      cost: Math.max(1, Math.floor(Number($('podium-cost')?.value) || 500)),
      sendChat: true,
      deckTriggerLabel: ($('podium-deck-trigger')?.value || '').trim(),
      triggerChannelPointsAlert: $('podium-trigger-cp-alert')?.checked === true,
    };
  }

  function renderScopeWarning() {
    const el = $('podium-scope-warning');
    if (!el) return;
    const missing =
      state.oauth && state.oauth.missingManageRedemptionsScope;
    if (missing) {
      el.style.display = 'block';
      el.textContent =
        'Reconnect Twitch in Settings to grant channel:manage:redemptions. VirtualDeck needs it to create and rename the podium reward.';
    } else {
      el.style.display = 'none';
      el.textContent = '';
    }
  }

  function renderStatus() {
    const line = $('podium-status-line');
    const cfg = state.config || defaultConfig();
    if (!line) return;
    if (!cfg.rewardId) {
      line.textContent = 'No linked Twitch reward yet. Adjust settings and click “Create reward on Twitch”.';
      return;
    }
    const nextIdx = cfg.currentSpotIndex || 0;
    const nextTitle =
      nextIdx < cfg.spotCount
        ? (cfg.spotTitles && cfg.spotTitles[nextIdx]) || '—'
        : 'Paused (podium full)';
    line.textContent = `Linked reward ID: ${cfg.rewardId} · Next spot: ${nextTitle} (${nextIdx + 1} of ${cfg.spotCount})`;
  }

  function renderWinners() {
    const list = $('podium-winners-list');
    if (!list) return;
    const cfg = state.config || defaultConfig();
    list.innerHTML = '';
    const winners = cfg.winners || [];
    if (!winners.length) {
      const li = document.createElement('li');
      li.textContent = 'No claims yet this stream.';
      list.appendChild(li);
      return;
    }
    winners.forEach((w) => {
      const li = document.createElement('li');
      const name = w.display_name || w.user_login || w.user_name || w.user_id || 'Viewer';
      li.textContent = `${w.place || ''} — ${name}`;
      list.appendChild(li);
    });
  }

  function render() {
    const cfg = state.config || defaultConfig();
    if ($('podium-enabled')) $('podium-enabled').checked = cfg.enabled !== false;
    if ($('podium-spot-count')) $('podium-spot-count').value = String(cfg.spotCount || 3);
    if ($('podium-cost')) $('podium-cost').value = String(cfg.cost || 500);
    if ($('podium-deck-trigger')) $('podium-deck-trigger').value = cfg.deckTriggerLabel || '';
    if ($('podium-trigger-cp-alert')) {
      $('podium-trigger-cp-alert').checked = cfg.triggerChannelPointsAlert === true;
    }
    buildSpotFields();
    renderScopeWarning();
    renderStatus();
    renderWinners();
  }

  function setActionStatus(text) {
    const el = $('podium-action-status');
    if (el) el.textContent = text || '';
  }

  function openPanel() {
    const modal = $('podium-panel-modal');
    if (modal) modal.classList.remove('hidden');
    void refreshFromMain();
  }

  function closePanel() {
    const modal = $('podium-panel-modal');
    if (modal) modal.classList.add('hidden');
  }

  async function onSave() {
    if (!api('savePodiumConfig')) return;
    const partial = readFormIntoPartial();
    const res = await api('savePodiumConfig')(partial);
    if (res && res.ok === false) {
      setActionStatus(res.error || 'Save failed');
    } else if (res && res.config) {
      state.config = res.config;
      render();
      setActionStatus('Settings saved.');
    } else {
      await refreshFromMain();
      setActionStatus('Settings saved.');
    }
  }

  async function onCreate() {
    if (!api('podiumCreateReward')) return;
    setActionStatus('Creating reward on Twitch…');
    const partial = readFormIntoPartial();
    const res = await api('podiumCreateReward')(partial);
    if (!res || !res.ok) {
      if (res && res.missingScopes && res.missingScopes.length) {
        setActionStatus('Missing Twitch scope. Reconnect Twitch to grant channel:manage:redemptions.');
        await refreshFromMain();
        return;
      }
      setActionStatus((res && res.error) || 'Could not create reward.');
      return;
    }
    state.config = res.config || state.config;
    render();
    setActionStatus('Reward created and linked.');
  }

  async function onDelete() {
    if (!api('podiumDeleteReward')) return;
    if (!window.confirm('Delete this custom reward from Twitch and unlink it in VirtualDeck?')) return;
    setActionStatus('Deleting…');
    const res = await api('podiumDeleteReward')();
    if (!res || !res.ok) {
      setActionStatus((res && res.error) || 'Delete failed.');
      return;
    }
    state.config = res.config || defaultConfig();
    render();
    setActionStatus('Reward deleted and unlinked.');
  }

  async function onResetStream() {
    if (!api('podiumResetStream')) return;
    const res = await api('podiumResetStream')();
    if (!res || !res.ok) {
      setActionStatus((res && res.error) || 'Reset failed.');
      return;
    }
    state.config = res.config || state.config;
    render();
    setActionStatus('Podium reset for the next stream.');
  }

  function bind() {
    $('podium-panel-close')?.addEventListener('click', closePanel);
    $('podium-panel-backdrop')?.addEventListener('click', closePanel);
    $('podium-spot-count')?.addEventListener('change', buildSpotFields);
    $('podium-save-config-btn')?.addEventListener('click', () => void onSave());
    $('podium-create-reward-btn')?.addEventListener('click', () => void onCreate());
    $('podium-delete-reward-btn')?.addEventListener('click', () => void onDelete());
    $('podium-reset-stream-btn')?.addEventListener('click', () => void onResetStream());
    $('menu-tools-podium')?.addEventListener('click', (e) => {
      e.preventDefault();
      openPanel();
    });
    if (api('onPodiumStateChanged')) {
      api('onPodiumStateChanged')((payload) => {
        if (payload && payload.config) state.config = payload.config;
        render();
      });
    }
  }

  document.addEventListener('DOMContentLoaded', bind);

  window.vdPodiumPanel = { openPanel, closePanel, refreshFromMain };
})();