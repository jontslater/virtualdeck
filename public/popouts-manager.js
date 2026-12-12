/**
 * Main-window Pop-out Manager UI (Preferences section).
 */
(function () {
  const FACT_CATEGORY_OPTIONS = [
    ['gaming', 'Gaming history'],
    ['science', 'Science'],
    ['space', 'Space'],
    ['animals', 'Animals'],
    ['history', 'History'],
    ['food', 'Food'],
    ['movies_tv', 'Movies & TV'],
    ['sports', 'Sports'],
    ['weird', 'Weird & fun facts'],
  ];

  const LABELS = {
    buttons: 'Buttons',
    chat: 'Twitch Chat',
    stats: 'Stream Stats',
    raven: 'Raven Replies',
    reminders: 'Reminders',
    events: 'Live Events',
  };

  let dragId = null;
  let localConfig = null;

  function el(id) {
    return document.getElementById(id);
  }

  async function loadConfig() {
    const list = el('popouts-manager-list');
    if (list) {
      list.setAttribute('aria-busy', 'true');
      if (!localConfig) {
        list.innerHTML =
          '<p class="popouts-manager-placeholder">Loading pop-outs…</p>';
      }
    }
    if (!window.electronAPI || !window.electronAPI.popoutsGetConfig) return null;
    localConfig = await window.electronAPI.popoutsGetConfig();
    return localConfig;
  }

  async function refreshWhenPreferencesOpen() {
    await loadConfig();
    const dockCb = el('popouts-dock-combined');
    if (dockCb && localConfig) dockCb.checked = !!localConfig.dockCombined;
    renderList();
  }

  function renderList() {
    const list = el('popouts-manager-list');
    if (!list || !localConfig) return;
    list.innerHTML = '';
    list.setAttribute('aria-busy', 'false');
    const entries = [...localConfig.entries].sort((a, b) => a.order - b.order);
    entries.forEach((entry) => {
      const row = document.createElement('div');
      row.className = 'popouts-manager-row';
      row.draggable = true;
      row.dataset.id = entry.id;
      row.innerHTML = `
        <span class="popouts-drag-handle" title="Drag to reorder">⋮⋮</span>
        <label class="popouts-toggle-label">
          <input type="checkbox" class="popouts-enabled-cb" data-id="${entry.id}" ${entry.enabled ? 'checked' : ''} />
          <span>${LABELS[entry.id] || entry.id}</span>
        </label>
        <button type="button" class="preference-button popouts-open-btn" data-id="${entry.id}">Open</button>
        <button type="button" class="preference-button popouts-edit-btn" data-id="${entry.id}">Customize</button>
      `;
      row.addEventListener('dragstart', () => {
        dragId = entry.id;
        row.classList.add('dragging');
      });
      row.addEventListener('dragend', () => {
        dragId = null;
        row.classList.remove('dragging');
      });
      row.addEventListener('dragover', (e) => e.preventDefault());
      row.addEventListener('drop', (e) => {
        e.preventDefault();
        const targetId = entry.id;
        if (!dragId || dragId === targetId) return;
        reorder(dragId, targetId);
      });
      list.appendChild(row);
    });

    list.querySelectorAll('.popouts-enabled-cb').forEach((cb) => {
      cb.addEventListener('change', () => {
        const id = cb.dataset.id;
        localConfig.entries = localConfig.entries.map((e) =>
          e.id === id ? { ...e, enabled: cb.checked } : e,
        );
      });
    });
    list.querySelectorAll('.popouts-open-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.id;
        if (window.electronAPI.popoutsOpen) window.electronAPI.popoutsOpen(id);
      });
    });
    list.querySelectorAll('.popouts-edit-btn').forEach((btn) => {
      btn.addEventListener('click', () => openCustomize(btn.dataset.id));
    });
  }

  function reorder(fromId, toId) {
    const entries = [...localConfig.entries].sort((a, b) => a.order - b.order);
    const fromIdx = entries.findIndex((e) => e.id === fromId);
    const toIdx = entries.findIndex((e) => e.id === toId);
    if (fromIdx < 0 || toIdx < 0) return;
    const [item] = entries.splice(fromIdx, 1);
    entries.splice(toIdx, 0, item);
    entries.forEach((e, i) => {
      e.order = i;
    });
    localConfig.entries = entries;
    renderList();
    void saveAll();
  }

  function openCustomize(id) {
    const entry = localConfig.entries.find((e) => e.id === id);
    if (!entry) return;
    const panel = el('popouts-customize-panel');
    const body = el('popouts-customize-body');
    if (!panel || !body) return;
    panel.classList.remove('hidden');
    panel.dataset.editId = id;
    el('popouts-customize-title').textContent = `Customize: ${LABELS[id] || id}`;
    body.innerHTML = buildCustomizeForm(entry);
    bindCustomizeHandlers(entry);
  }

  function buildCustomizeForm(entry) {
    const c = entry.customization || {};
    const common = `
      <div class="preference-item">
        <label>Font size <input type="number" id="pc-font" min="10" max="24" value="${entry.fontSize || 13}" /></label>
      </div>
      <div class="preference-item">
        <label>Opacity <input type="number" id="pc-opacity" min="0.4" max="1" step="0.05" value="${entry.opacity ?? 0.92}" /></label>
      </div>
      <div class="preference-item">
        <label><input type="checkbox" id="pc-aot" ${entry.alwaysOnTop ? 'checked' : ''}/> Always on top</label>
      </div>
      <div class="preference-item">
        <label><input type="checkbox" id="pc-compact" ${entry.compact ? 'checked' : ''}/> Compact mode</label>
      </div>
      <div class="preference-item">
        <label><input type="checkbox" id="pc-framed" ${entry.framed ? 'checked' : ''}/> Framed window</label>
      </div>
    `;
    if (entry.id === 'chat') {
      return (
        common +
        `<div class="preference-item"><label><input type="checkbox" id="pc-ts" ${c.showTimestamps !== false ? 'checked' : ''}/> Show timestamps</label></div>`
      );
    }
    if (entry.id === 'buttons') {
      return (
        common +
        `<div class="preference-item"><label><input type="checkbox" id="pc-show-hk" ${c.showHotkeys !== false ? 'checked' : ''}/> Show hotkeys</label></div>
         <div class="preference-item"><label>Grid columns <input type="number" id="pc-cols" min="1" max="8" value="${c.gridCols || 3}"/></label></div>
         <div class="preference-item"><label>Grid rows <input type="number" id="pc-rows" min="1" max="8" value="${c.gridRows || 3}"/></label></div>
         <div class="preference-item"><label>Button IDs (comma-separated, empty = all)<input class="preference-input" id="pc-btn-ids" value="${(c.buttonIds || []).join(', ')}"/></label></div>`
      );
    }
    if (entry.id === 'stats') {
      return (
        common +
        `<div class="preference-item"><label><input type="checkbox" id="pc-v" ${c.showViewers !== false ? 'checked' : ''}/> Viewers</label></div>
         <div class="preference-item"><label><input type="checkbox" id="pc-fs" ${c.showFollowersStream !== false ? 'checked' : ''}/> Followers this stream</label></div>
         <div class="preference-item"><label><input type="checkbox" id="pc-ss" ${c.showSubsStream !== false ? 'checked' : ''}/> Subs this stream</label></div>
         <div class="preference-item"><label><input type="checkbox" id="pc-up" ${c.showUptime !== false ? 'checked' : ''}/> Uptime</label></div>
         <div class="preference-item"><label><input type="checkbox" id="pc-sub" ${c.showSubathon ? 'checked' : ''}/> Subathon countdown</label></div>
         <div class="preference-item"><label>Subathon end (ISO) <input class="preference-input" id="pc-sub-end" value="${c.subathonEndIso || ''}" placeholder="2026-12-31T23:59:59Z"/></label></div>`
      );
    }
    if (entry.id === 'reminders') {
      const mode = c.reminderMode === 'talking_points' ? 'talking_points' : 'talk';
      const categories = Array.isArray(c.categories) ? c.categories : FACT_CATEGORY_OPTIONS.map((x) => x[0]);
      const catBoxes = FACT_CATEGORY_OPTIONS.map(
        ([id, label]) =>
          `<label style="display:inline-flex;align-items:center;gap:4px;margin-right:10px;font-size:12px;">
            <input type="checkbox" class="tp-cat" value="${id}" ${categories.includes(id) ? 'checked' : ''}/> ${label}
          </label>`,
      ).join('');
      const items = c.items || [];
      const rows = items
        .map(
          (it, i) =>
            `<div class="preference-item reminder-item-row" data-idx="${i}">
              <input class="preference-input" data-field="text" value="${it.text || ''}" placeholder="Reminder text"/>
              <select data-field="triggerType">
                <option value="interval" ${it.triggerType === 'interval' ? 'selected' : ''}>Every N minutes</option>
                <option value="talking" ${it.triggerType === 'talking' ? 'selected' : ''}>Low talk time</option>
              </select>
              <input type="number" data-field="intervalMinutes" min="1" value="${it.intervalMinutes || 15}" title="Minutes"/>
              <button type="button" class="preference-button rm-del">Remove</button>
            </div>`,
        )
        .join('');
      return (
        common +
        `<div class="preference-item">
          <label for="pc-reminder-mode">Reminder mode</label>
          <select id="pc-reminder-mode" class="preference-input">
            <option value="talk" ${mode === 'talk' ? 'selected' : ''}>Remind me to talk (free)</option>
            <option value="talking_points" ${mode === 'talking_points' ? 'selected' : ''} data-pro-option="1">Give me something to talk about (Pro)</option>
          </select>
          <p id="pc-reminder-mode-hint" style="font-size:12px;color:var(--text-secondary);margin:6px 0 0"></p>
        </div>
        <div id="talking-points-params" class="${mode === 'talking_points' ? '' : 'hidden'}">
          <div class="preference-item"><label><input type="checkbox" id="pc-game-facts" ${c.gameFactsEnabled !== false ? 'checked' : ''}/> Game facts (uses current Twitch category when live)</label></div>
          <div class="preference-item"><span style="font-size:12px">Fallback categories</span><div style="margin-top:6px;line-height:1.6">${catBoxes}</div></div>
          <div class="preference-item"><label>Custom topic <input class="preference-input" id="pc-custom-topic" value="${c.customTopic || ''}" placeholder="Optional"/></label></div>
          <div class="preference-item"><label><input type="checkbox" id="pc-family-friendly" ${c.familyFriendly !== false ? 'checked' : ''}/> Family-friendly filter</label></div>
          <div class="preference-item"><label>Fact length
            <select id="pc-fact-len" class="preference-input"><option value="short" ${c.factLength !== 'medium' ? 'selected' : ''}>Short</option><option value="medium" ${c.factLength === 'medium' ? 'selected' : ''}>Medium</option></select>
          </label></div>
          <div class="preference-item"><label><input type="checkbox" id="pc-no-repeat" ${c.noRepeatInSession !== false ? 'checked' : ''}/> No repeats this session</label></div>
          <p style="font-size:12px;color:var(--text-secondary)">Talking points use your Raven LLM key when configured, otherwise the offline fact pack. Never sent to Twitch chat.</p>
        </div>
        <p style="font-size:12px;color:var(--text-secondary)">Talking triggers use local mic RMS (no cloud). When talk-time % over the last window is below threshold, the reminder shows.</p>
         <div class="preference-item"><label>VAD window (minutes) <input type="number" id="pc-vad-win" value="${c.vadWindowMinutes || 5}"/></label></div>
         <div class="preference-item"><label>Min talk % <input type="number" id="pc-vad-pct" value="${c.minTalkPercent ?? 8}"/></label></div>
         <div class="preference-item"><label>RMS threshold <input type="number" step="0.001" id="pc-vad-th" value="${c.vadThreshold ?? 0.018}"/></label></div>
         <div id="reminder-items">${rows}</div>
         <button type="button" class="preference-button" id="reminder-add">Add reminder</button>`
      );
    }
    if (entry.id === 'events') {
      const types = c.types || {};
      const keys = ['follow', 'subscribe', 'gift', 'cheer', 'raid', 'redeem'];
      return (
        common +
        keys
          .map((k) => {
            const t = types[k] || { show: true, style: 'default' };
            return `<div class="preference-item"><label><input type="checkbox" data-ev="${k}" ${t.show !== false ? 'checked' : ''}/> ${k}</label></div>`;
          })
          .join('')
      );
    }
    return common;
  }

  async function bindReminderModeUi(entry) {
    const modeSel = el('pc-reminder-mode');
    const params = el('talking-points-params');
    const hint = el('pc-reminder-mode-hint');
    if (!modeSel) return;
    let pro = false;
    try {
      if (window.electronAPI && window.electronAPI.licenseGetStatus) {
        const st = await window.electronAPI.licenseGetStatus();
        pro = !!(st && st.aiAssistant);
      }
    } catch {
      pro = false;
    }
    const proOpt = modeSel.querySelector('[data-pro-option]');
    if (proOpt && !pro) {
      proOpt.disabled = true;
      if (hint) {
        hint.textContent = 'Talking points require VirtualDeck Pro.';
      }
      if (modeSel.value === 'talking_points') modeSel.value = 'talk';
    } else if (hint) {
      hint.textContent = '';
    }
    const sync = () => {
      const talking = modeSel.value === 'talking_points';
      if (params) params.classList.toggle('hidden', !talking);
      if (!pro && talking) {
        modeSel.value = 'talk';
        if (window.vdLicense && window.vdLicense.showUpsell) {
          window.vdLicense.showUpsell('Talking points are part of VirtualDeck Pro.');
        }
        if (params) params.classList.add('hidden');
      }
    };
    modeSel.onchange = sync;
    sync();
  }

  function bindCustomizeHandlers(entry) {
    if (entry.id === 'reminders') void bindReminderModeUi(entry);
    const addBtn = el('reminder-add');
    if (addBtn) {
      addBtn.onclick = () => {
        entry.customization.items = entry.customization.items || [];
        entry.customization.items.push({
          id: `r-${Date.now()}`,
          text: 'Remember to talk!',
          triggerType: 'interval',
          intervalMinutes: 15,
          style: 'default',
        });
        openCustomize(entry.id);
      };
    }
    document.querySelectorAll('.rm-del').forEach((btn) => {
      btn.onclick = () => {
        const row = btn.closest('.reminder-item-row');
        const idx = Number(row.dataset.idx);
        entry.customization.items.splice(idx, 1);
        openCustomize(entry.id);
      };
    });
    const applyBtn = el('popouts-customize-apply');
    if (applyBtn) {
      applyBtn.onclick = () => {
        applyCustomizeForm(entry);
        el('popouts-customize-panel').classList.add('hidden');
        renderList();
        void saveAll();
      };
    }
  }

  function applyCustomizeForm(entry) {
    const g = (id) => el(id);
    entry.fontSize = Number(g('pc-font')?.value) || 13;
    entry.opacity = Number(g('pc-opacity')?.value) || 0.92;
    entry.alwaysOnTop = !!g('pc-aot')?.checked;
    entry.compact = !!g('pc-compact')?.checked;
    entry.framed = !!g('pc-framed')?.checked;
    const c = entry.customization || (entry.customization = {});
    if (entry.id === 'chat') c.showTimestamps = !!g('pc-ts')?.checked;
    if (entry.id === 'buttons') {
      c.showHotkeys = !!g('pc-show-hk')?.checked;
      c.gridCols = Number(g('pc-cols')?.value) || 3;
      c.gridRows = Number(g('pc-rows')?.value) || 3;
      const raw = g('pc-btn-ids')?.value || '';
      c.buttonIds = raw
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
    }
    if (entry.id === 'stats') {
      c.showViewers = !!g('pc-v')?.checked;
      c.showFollowersStream = !!g('pc-fs')?.checked;
      c.showSubsStream = !!g('pc-ss')?.checked;
      c.showUptime = !!g('pc-up')?.checked;
      c.showSubathon = !!g('pc-sub')?.checked;
      c.subathonEndIso = g('pc-sub-end')?.value || '';
    }
    if (entry.id === 'reminders') {
      c.reminderMode = g('pc-reminder-mode')?.value === 'talking_points' ? 'talking_points' : 'talk';
      c.gameFactsEnabled = !!g('pc-game-facts')?.checked;
      c.categories = [];
      document.querySelectorAll('.tp-cat:checked').forEach((cb) => c.categories.push(cb.value));
      c.customTopic = g('pc-custom-topic')?.value?.trim() || '';
      c.familyFriendly = !!g('pc-family-friendly')?.checked;
      c.factLength = g('pc-fact-len')?.value === 'medium' ? 'medium' : 'short';
      c.noRepeatInSession = !!g('pc-no-repeat')?.checked;
      c.vadWindowMinutes = Number(g('pc-vad-win')?.value) || 5;
      c.minTalkPercent = Number(g('pc-vad-pct')?.value) || 8;
      c.vadThreshold = Number(g('pc-vad-th')?.value) || 0.018;
      c.items = [];
      document.querySelectorAll('.reminder-item-row').forEach((row) => {
        c.items.push({
          id: `r-${c.items.length}`,
          text: row.querySelector('[data-field="text"]').value,
          triggerType: row.querySelector('[data-field="triggerType"]').value,
          intervalMinutes: Number(row.querySelector('[data-field="intervalMinutes"]').value) || 15,
          style: 'default',
        });
      });
    }
    if (entry.id === 'events') {
      c.types = c.types || {};
      document.querySelectorAll('[data-ev]').forEach((cb) => {
        const k = cb.dataset.ev;
        c.types[k] = { show: cb.checked, style: 'default' };
      });
    }
    localConfig.entries = localConfig.entries.map((e) => (e.id === entry.id ? entry : e));
  }

  async function saveAll() {
    if (!window.electronAPI.popoutsSaveConfig || !localConfig) return;
    await window.electronAPI.popoutsSaveConfig(localConfig);
    if (window.notificationManager) window.notificationManager.show('Pop-out settings saved', 'success');
  }

  function initPopoutsManager() {
    const dockCb = el('popouts-dock-combined');
    if (dockCb) {
      dockCb.addEventListener('change', () => {
        if (localConfig) localConfig.dockCombined = dockCb.checked;
      });
    }
    const arrangeBtn = el('popouts-arrange-btn');
    if (arrangeBtn) {
      arrangeBtn.addEventListener('click', () => {
        if (window.electronAPI.popoutsArrange) window.electronAPI.popoutsArrange();
      });
    }
    const saveBtn = el('popouts-manager-save');
    if (saveBtn) saveBtn.addEventListener('click', () => void saveAll());

    const closeCust = el('popouts-customize-close');
    if (closeCust) {
      closeCust.addEventListener('click', () => el('popouts-customize-panel').classList.add('hidden'));
    }

    void loadConfig().then((cfg) => {
      if (!cfg) return;
      if (dockCb) dockCb.checked = !!cfg.dockCombined;
      renderList();
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initPopoutsManager);
  } else {
    initPopoutsManager();
  }

  window.vdPopoutsManager = { loadConfig, renderList, openCustomize, refreshWhenPreferencesOpen };
})();