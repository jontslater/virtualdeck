/**
 * Chat counters dashboard (Tools → Counters).
 */
(function () {
  let state = { data: null, selectedId: null };

  function $(id) {
    return document.getElementById(id);
  }

  function api(name) {
    return window.electronAPI && window.electronAPI[name];
  }

  function defaultData() {
    return { counters: [], cooldowns: { global: {}, perUser: {} } };
  }

  function normalizeCommand(value) {
    const raw = String(value || '').trim();
    if (!raw) return '';
    return raw.startsWith('!') ? raw.slice(1).toLowerCase() : raw.toLowerCase();
  }

  function createId() {
    return `ctr_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
  }

  function blankCounter() {
    return {
      id: createId(),
      name: 'New Counter',
      command: '',
      rewardId: '',
      rewardName: '',
      messageTemplate: '{streamer} has triggered {counter} {count} times.',
      enabled: true,
      perUserCooldownSeconds: 0,
      globalCooldownSeconds: 0,
      count: 0,
    };
  }

  async function loadData() {
    if (!api('loadCounters')) {
      state.data = defaultData();
      return state.data;
    }
    const raw = await api('loadCounters')();
    state.data = raw && typeof raw === 'object' ? raw : defaultData();
    if (!Array.isArray(state.data.counters)) state.data.counters = [];
    if (!state.data.cooldowns) state.data.cooldowns = { global: {}, perUser: {} };
    return state.data;
  }

  async function persistData() {
    if (api('saveCounters')) await api('saveCounters')(state.data);
  }

  function fillTemplate(template, counter, streamerName, userName) {
    const count = counter.count != null ? String(counter.count) : '0';
    return String(template || '')
      .replace(/\{count\}/g, count)
      .replace(/\{streamer\}/g, streamerName || 'streamer')
      .replace(/\{user\}/g, userName || 'viewer')
      .replace(/\{counter\}/g, counter.name || 'counter');
  }

  function readEditorIntoCounter(base) {
    const counter = { ...base };
    counter.name = ($('counters-edit-name')?.value || '').trim() || 'Counter';
    counter.command = normalizeCommand($('counters-edit-command')?.value);
    counter.rewardId = $('counters-edit-reward-id')?.value?.trim() || '';
    counter.rewardName = ($('counters-edit-reward-name')?.value || '').trim();
    counter.messageTemplate = $('counters-message-template')?.value ?? counter.messageTemplate;
    counter.enabled = $('counters-edit-enabled')?.checked !== false;
    counter.perUserCooldownSeconds = Math.max(0, Number($('counters-edit-user-cooldown')?.value) || 0);
    counter.globalCooldownSeconds = Math.max(0, Number($('counters-edit-global-cooldown')?.value) || 0);
    const manualCount = Number($('counters-edit-count')?.value);
    if (Number.isFinite(manualCount) && manualCount >= 0) counter.count = Math.floor(manualCount);
    return counter;
  }

  function populateEditor(counter) {
    if (!counter) return;
    $('counters-edit-name').value = counter.name || '';
    $('counters-edit-command').value = counter.command ? `!${counter.command}` : '';
    $('counters-edit-reward-id').value = counter.rewardId || '';
    $('counters-edit-reward-name').value = counter.rewardName || '';
    $('counters-message-template').value =
      counter.messageTemplate || '{streamer} has triggered {counter} {count} times.';
    $('counters-edit-enabled').checked = counter.enabled !== false;
    $('counters-edit-user-cooldown').value = counter.perUserCooldownSeconds || 0;
    $('counters-edit-global-cooldown').value = counter.globalCooldownSeconds || 0;
    $('counters-edit-count').value = counter.count != null ? counter.count : 0;
    const select = $('counters-edit-reward-select');
    if (select && counter.rewardId) {
      const opt = Array.from(select.options).find((o) => o.dataset.rewardId === counter.rewardId);
      if (opt) select.value = opt.value;
    }
  }

  function selectedCounter() {
    return (state.data.counters || []).find((c) => c.id === state.selectedId) || null;
  }

  function renderList() {
    const list = $('counters-list');
    if (!list) return;
    const counters = state.data.counters || [];
    if (!counters.length) {
      list.innerHTML =
        '<p style="font-size:12px;color:var(--text-secondary);margin:0;">No counters yet. Click <strong>Add counter</strong> to create one.</p>';
      return;
    }
    list.innerHTML = counters
      .map((c) => {
        const cmd = c.command ? `!${c.command}` : '(no command)';
        const active = c.id === state.selectedId ? ' style="border-color:var(--accent-primary);"' : '';
        return `<button type="button" class="counter-card counter-list-btn" data-id="${c.id}"${active}>
          <div class="counter-card-head">
            <h4>${c.name || 'Counter'}${c.enabled === false ? ' (off)' : ''}</h4>
            <span class="counter-count-badge">${c.count != null ? c.count : 0}</span>
          </div>
          <div style="font-size:11px;color:var(--text-secondary);">${cmd}${c.rewardName ? ` · redeem: ${c.rewardName}` : ''}</div>
        </button>`;
      })
      .join('');
    list.querySelectorAll('.counter-list-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        saveCurrentEditorIfAny();
        state.selectedId = btn.getAttribute('data-id');
        populateEditor(selectedCounter());
        renderList();
      });
    });
  }

  function saveCurrentEditorIfAny() {
    const cur = selectedCounter();
    if (!cur) return;
    const idx = state.data.counters.findIndex((c) => c.id === cur.id);
    if (idx < 0) return;
    state.data.counters[idx] = readEditorIntoCounter(cur);
  }

  async function saveAll() {
    saveCurrentEditorIfAny();
    await persistData();
    renderList();
    populateEditor(selectedCounter());
    if (typeof showCustomAlert === 'function') showCustomAlert('Counters saved.', 'success');
  }

  async function loadRewards() {
    const select = $('counters-edit-reward-select');
    if (!select || !window.vdChannelRewards) return;
    const status = $('counters-rewards-status');
    if (status) status.textContent = 'Loading rewards…';
    const res = await window.vdChannelRewards.loadRewardsIntoSelect(select, {
      placeholder: '-- Optional channel point reward --',
    });
    if (status) {
      status.textContent = res.ok
        ? `${(res.rewards || []).length} rewards loaded`
        : res.error || 'Could not load rewards';
    }
    const cur = selectedCounter();
    if (cur && cur.rewardId) {
      const opt = Array.from(select.options).find((o) => o.dataset.rewardId === cur.rewardId);
      if (opt) select.value = opt.value;
    }
  }

  function openPanel() {
    const modal = $('counters-panel-modal');
    if (!modal) return;
    modal.classList.remove('hidden');
    if (api('disableHotkeys')) api('disableHotkeys')();
    void refreshPanel();
  }

  function closePanel() {
    const modal = $('counters-panel-modal');
    if (modal) modal.classList.add('hidden');
    if (api('enableHotkeys')) api('enableHotkeys')();
  }

  async function refreshPanel() {
    await loadData();
    if (!state.selectedId && state.data.counters.length) {
      state.selectedId = state.data.counters[0].id;
    }
    renderList();
    populateEditor(selectedCounter());
    await loadRewards();
  }

  function bind() {
    $('counters-panel-close')?.addEventListener('click', closePanel);
    $('counters-panel-backdrop')?.addEventListener('click', closePanel);
    $('counters-save-btn')?.addEventListener('click', () => saveAll());
    $('counters-load-rewards-btn')?.addEventListener('click', () => loadRewards());
    $('counters-add-btn')?.addEventListener('click', () => {
      saveCurrentEditorIfAny();
      const c = blankCounter();
      state.data.counters.push(c);
      state.selectedId = c.id;
      renderList();
      populateEditor(c);
    });
    $('counters-delete-btn')?.addEventListener('click', () => {
      const cur = selectedCounter();
      if (!cur) return;
      if (!confirm(`Delete counter "${cur.name}"?`)) return;
      state.data.counters = state.data.counters.filter((c) => c.id !== cur.id);
      state.selectedId = state.data.counters[0]?.id || null;
      renderList();
      populateEditor(selectedCounter());
    });
    $('counters-reset-count-btn')?.addEventListener('click', () => {
      const el = $('counters-edit-count');
      if (el) el.value = '0';
    });
    $('counters-edit-reward-select')?.addEventListener('change', () => {
      const select = $('counters-edit-reward-select');
      if (!select || !window.vdChannelRewards) return;
      const picked = window.vdChannelRewards.selectedRewardFromSelect(select);
      if ($('counters-edit-reward-id')) $('counters-edit-reward-id').value = picked.rewardId || '';
      if ($('counters-edit-reward-name') && picked.rewardName) {
        $('counters-edit-reward-name').value = picked.rewardName;
      }
    });
    if (api('onCountersUpdated')) {
      api('onCountersUpdated')((payload) => {
        if (payload && typeof payload === 'object') state.data = payload;
        if (!state.selectedId && state.data.counters?.length) state.selectedId = state.data.counters[0].id;
        renderList();
        if (selectedCounter()) populateEditor(selectedCounter());
      });
    }

    $('menu-tools-counters')?.addEventListener('click', (e) => {
      e.preventDefault();
      openPanel();
    });
  }

  document.addEventListener('DOMContentLoaded', bind);

  window.closeCountersPanel = closePanel;
  window.vdCountersPanel = { openPanel, closePanel, refreshPanel, getData: () => state.data };
})();