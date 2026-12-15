/**
 * Minimal variable picker: in-field { } button, { autocomplete, live preview.
 */
(function (global) {
  const CATALOGS = {
    'counter-message': [
      { token: 'count', label: 'Current count' },
      { token: 'streamer', label: "Streamer's name" },
      { token: 'user', label: "Viewer's name" },
      { token: 'counter', label: 'Counter name' },
    ],
    'daily-checkin-chat': [
      { token: 'username', label: "Viewer's username" },
      { token: 'display_name', label: "Viewer's display name" },
      { token: 'total_checkins', label: 'Total check-ins' },
      { token: 'streak', label: 'Check-in streak' },
    ],
    'daily-checkin-already': [
      { token: 'username', label: "Viewer's username" },
      { token: 'display_name', label: "Viewer's display name" },
      { token: 'total_checkins', label: 'Total check-ins' },
      { token: 'streak', label: 'Check-in streak' },
    ],
    'alert-text': [
      { token: 'username', label: "Viewer's username" },
      { token: 'display_name', label: 'Display name' },
      { token: 'user', label: "Viewer's name" },
      { token: 'tier', label: 'Sub tier' },
      { token: 'months', label: 'Sub months' },
      { token: 'viewers', label: 'Raid viewers' },
      { token: 'bits', label: 'Bits amount' },
      { token: 'message', label: 'Chat or redeem message' },
      { token: 'reward', label: 'Reward title' },
      { token: 'recipient', label: 'Gift recipient' },
      { token: 'count', label: 'Gift or batch count' },
      { token: 'total_checkins', label: 'Check-in total' },
      { token: 'streak', label: 'Check-in streak' },
      { token: 'socials', label: 'Social links' },
    ],
    'alert-tts': [
      { token: 'username', label: "Viewer's username" },
      { token: 'display_name', label: 'Display name' },
      { token: 'user', label: "Viewer's name" },
      { token: 'tier', label: 'Sub tier' },
      { token: 'months', label: 'Sub months' },
      { token: 'viewers', label: 'Raid viewers' },
      { token: 'bits', label: 'Bits amount' },
      { token: 'message', label: 'Chat or redeem message' },
      { token: 'reward', label: 'Reward title' },
      { token: 'recipient', label: 'Gift recipient' },
      { token: 'count', label: 'Gift count' },
      { token: 'socials', label: 'Social links' },
    ],
    'speak-tts': [
      { token: 'user', label: "Viewer's name" },
      { token: 'username', label: 'Username' },
      { token: 'display_name', label: 'Display name' },
    ],
    'commercial-chat': [{ token: 'user', label: "Viewer's name" }],
    'raid-shoutout': [
      { token: 'raider', label: 'Raider login' },
      { token: 'viewers', label: 'Raid viewer count' },
      { token: 'game', label: 'Raider last game' },
      { token: 'title', label: 'Raider stream title' },
    ],
    'watch-streak': [
      { token: 'user', label: "Viewer's name" },
      { token: 'username', label: 'Username' },
      { token: 'display_name', label: 'Display name' },
      { token: 'count', label: 'Streak count' },
      { token: 'streak', label: 'Streak count' },
    ],
    'macro-chat': [
      { token: 'user', label: "Viewer's name" },
      { token: 'username', label: 'Username' },
      { token: 'streamer', label: "Streamer's name" },
      { token: 'message', label: 'Trigger message' },
    ],
    'discord-message': [
      { token: 'user', label: "Viewer's name" },
      { token: 'username', label: 'Username' },
      { token: 'streamer', label: "Streamer's name" },
      { token: 'message', label: 'Message text' },
    ],
  };

  const PREVIEW_SAMPLES = {
    'counter-message': {
      count: '42',
      streamer: 'StreamerName',
      user: 'CoolViewer',
      counter: 'Scream',
    },
    'daily-checkin-chat': {
      username: 'coolviewer',
      display_name: 'CoolViewer',
      total_checkins: '12',
      streak: '3',
    },
    'daily-checkin-already': {
      username: 'coolviewer',
      display_name: 'CoolViewer',
      total_checkins: '12',
      streak: '3',
    },
    'alert-text': {
      username: 'coolviewer',
      display_name: 'CoolViewer',
      user: 'coolviewer',
      tier: '1000',
      months: '6',
      viewers: '250',
      bits: '100',
      message: 'Hello!',
      reward: 'Hydrate',
      recipient: 'LuckyViewer',
      count: '5',
      total_checkins: '12',
      streak: '3',
      socials: 'Twitter: https://x.com/you',
    },
    'alert-tts': {
      username: 'coolviewer',
      display_name: 'CoolViewer',
      user: 'coolviewer',
      tier: '1000',
      months: '6',
      viewers: '250',
      bits: '100',
      message: 'Hello!',
      reward: 'Hydrate',
      recipient: 'LuckyViewer',
      count: '5',
      socials: 'Twitter: https://x.com/you',
    },
    'speak-tts': {
      user: 'CoolViewer',
      username: 'coolviewer',
      display_name: 'CoolViewer',
    },
    'commercial-chat': { user: 'CoolViewer' },
    'raid-shoutout': {
      raider: 'coolstreamer',
      viewers: '250',
      game: 'Just Chatting',
      title: 'Raid night!',
    },
    'watch-streak': {
      user: 'CoolViewer',
      username: 'coolviewer',
      display_name: 'CoolViewer',
      count: '50',
      streak: '50',
    },
    'macro-chat': {
      user: 'CoolViewer',
      username: 'coolviewer',
      streamer: 'StreamerName',
      message: 'Hello chat!',
    },
    'discord-message': {
      user: 'CoolViewer',
      username: 'coolviewer',
      streamer: 'StreamerName',
      message: 'Clip time!',
    },
  };

  /** @type {null | { field: HTMLInputElement | HTMLTextAreaElement, catalogId: string, popover: HTMLElement, mode: string, braceIndex: number, activeIndex: number, items: object[], braceBtn: HTMLButtonElement }} */
  let session = null;

  function fillPreview(template, catalogId) {
    const samples = PREVIEW_SAMPLES[catalogId] || {};
    let out = String(template || '');
    Object.keys(samples).forEach((key) => {
      out = out.split(`{${key}}`).join(samples[key]);
    });
    return out.replace(/\{[a-zA-Z0-9_]+\}/g, '…');
  }

  function updatePreview(wrap, field, catalogId) {
    const el = wrap.querySelector('.vd-var-preview');
    if (!el) return;
    const filled = fillPreview(field.value, catalogId);
    if (!field.value.trim()) {
      el.textContent = '';
      return;
    }
    el.textContent = `Preview: ${filled}`;
  }

  function filteredItems(catalogId, query) {
    const all = CATALOGS[catalogId] || [];
    const q = String(query || '')
      .trim()
      .toLowerCase();
    if (!q) return all;
    return all.filter((entry) => {
      const label = entry.label.toLowerCase();
      const token = entry.token.toLowerCase();
      return label.includes(q) || token.includes(q) || `{${token}`.includes(q);
    });
  }

  function closePopover() {
    if (session && session.popover && session.popover.parentNode) {
      session.popover.parentNode.removeChild(session.popover);
    }
    if (session && session.braceBtn) {
      session.braceBtn.setAttribute('aria-expanded', 'false');
    }
    session = null;
    document.removeEventListener('mousedown', onDocMouseDown, true);
  }

  function onDocMouseDown(ev) {
    if (!session) return;
    const shell = session.field.closest('.vd-var-input-shell');
    if (session.popover.contains(ev.target)) return;
    if (shell && shell.contains(ev.target)) return;
    closePopover();
  }

  function positionPopover(anchorEl) {
    if (!session || !session.popover) return;
    const rect = anchorEl.getBoundingClientRect();
    const menu = session.popover;
    const margin = 6;
    let top = rect.bottom + margin;
    const maxH = menu.offsetHeight || 200;
    if (top + maxH > window.innerHeight - 8) {
      top = Math.max(8, rect.top - margin - maxH);
    }
    let left = rect.left;
    const width = menu.offsetWidth || 240;
    if (left + width > window.innerWidth - 8) {
      left = window.innerWidth - width - 8;
    }
    menu.style.top = `${top}px`;
    menu.style.left = `${left}px`;
  }

  function renderPopoverItems() {
    if (!session) return;
    const { popover, items, activeIndex } = session;
    popover.innerHTML = '';
    if (!items.length) {
      const empty = document.createElement('div');
      empty.className = 'vd-var-popover-empty';
      empty.textContent = 'No matching variables';
      popover.appendChild(empty);
      return;
    }
    items.forEach((entry, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'vd-var-popover-item' + (idx === activeIndex ? ' is-active' : '');
      btn.setAttribute('role', 'option');
      btn.setAttribute('aria-selected', idx === activeIndex ? 'true' : 'false');
      btn.innerHTML =
        `<span class="vd-var-popover-item-label">${entry.label}</span>` +
        `<span class="vd-var-popover-item-token">{${entry.token}}</span>`;
      btn.addEventListener('mousedown', (e) => {
        e.preventDefault();
        session.activeIndex = idx;
        insertSelectedToken();
      });
      popover.appendChild(btn);
    });
  }

  function insertTokenAt(field, start, end, tokenText) {
    const before = field.value.slice(0, start);
    const after = field.value.slice(end);
    field.value = before + tokenText + after;
    const pos = start + tokenText.length;
    if (field.setSelectionRange) field.setSelectionRange(pos, pos);
    field.dispatchEvent(new Event('input', { bubbles: true }));
  }

  function insertSelectedToken() {
    if (!session || !session.items.length) {
      closePopover();
      return;
    }
    const entry = session.items[session.activeIndex] || session.items[0];
    const tokenText = `{${entry.token}}`;
    const field = session.field;

    if (session.mode === 'autocomplete' && session.braceIndex >= 0) {
      const end = field.selectionStart != null ? field.selectionStart : field.value.length;
      insertTokenAt(field, session.braceIndex, end, tokenText);
    } else {
      const start = field.selectionStart != null ? field.selectionStart : field.value.length;
      const end = field.selectionEnd != null ? field.selectionEnd : start;
      insertTokenAt(field, start, end, tokenText);
    }

    const wrap = field.closest('.vd-var-field-wrap');
    if (wrap) updatePreview(wrap, field, session.catalogId);
    closePopover();
    field.focus();
  }

  function openPopover(field, catalogId, braceBtn, mode, braceIndex) {
    const items = filteredItems(catalogId, mode === 'autocomplete' ? getAutocompleteQuery(field, braceIndex) : '');
    if (!items.length && mode === 'button') return;

    closePopover();

    const popover = document.createElement('div');
    popover.className = 'vd-var-popover';
    popover.setAttribute('role', 'listbox');
    document.body.appendChild(popover);

    session = {
      field,
      catalogId,
      popover,
      mode,
      braceIndex: braceIndex != null ? braceIndex : -1,
      activeIndex: 0,
      items,
      braceBtn,
    };

    renderPopoverItems();
    braceBtn.setAttribute('aria-expanded', 'true');
    positionPopover(field);
    document.addEventListener('mousedown', onDocMouseDown, true);
  }

  function getAutocompleteQuery(field, braceIndex) {
    if (braceIndex < 0) return '';
    const cursor = field.selectionStart != null ? field.selectionStart : field.value.length;
    if (cursor <= braceIndex) return '';
    return field.value.slice(braceIndex + 1, cursor);
  }

  function detectOpenBrace(field) {
    const cursor = field.selectionStart != null ? field.selectionStart : field.value.length;
    const before = field.value.slice(0, cursor);
    const idx = before.lastIndexOf('{');
    if (idx < 0) return null;
    const fragment = before.slice(idx + 1);
    if (fragment.includes('}') || fragment.includes(' ') || fragment.includes('\n')) return null;
    return idx;
  }

  function refreshAutocompleteSession() {
    if (!session || session.mode !== 'autocomplete') return;
    const braceIndex = session.braceIndex;
    session.items = filteredItems(session.catalogId, getAutocompleteQuery(session.field, braceIndex));
    if (session.activeIndex >= session.items.length) session.activeIndex = 0;
    renderPopoverItems();
    positionPopover(session.field);
  }

  function onFieldInput(field, catalogId, braceBtn, wrap) {
    updatePreview(wrap, field, catalogId);
    const braceIndex = detectOpenBrace(field);
    if (braceIndex != null) {
      openPopover(field, catalogId, braceBtn, 'autocomplete', braceIndex);
      refreshAutocompleteSession();
      return;
    }
    if (session && session.field === field && session.mode === 'autocomplete') {
      closePopover();
    }
  }

  function onFieldKeyDown(ev, field, catalogId, braceBtn, wrap) {
    if (session && session.field === field) {
      if (ev.key === 'Escape') {
        ev.preventDefault();
        closePopover();
        return;
      }
      if (session.items.length && (ev.key === 'Enter' || ev.key === 'Tab')) {
        ev.preventDefault();
        insertSelectedToken();
        return;
      }
      if (session.items.length && ev.key === 'ArrowDown') {
        ev.preventDefault();
        session.activeIndex = (session.activeIndex + 1) % session.items.length;
        renderPopoverItems();
        return;
      }
      if (session.items.length && ev.key === 'ArrowUp') {
        ev.preventDefault();
        session.activeIndex = (session.activeIndex - 1 + session.items.length) % session.items.length;
        renderPopoverItems();
        return;
      }
    }
    if (ev.key === '{' && !ev.shiftKey && !ev.ctrlKey && !ev.metaKey && !ev.altKey) {
      setTimeout(() => {
        const braceIndex = detectOpenBrace(field);
        if (braceIndex != null) {
          openPopover(field, catalogId, braceBtn, 'autocomplete', braceIndex);
          refreshAutocompleteSession();
        }
      }, 0);
    }
  }

  function attachToField(field, catalogId) {
    if (!field || field.dataset.vdVarPicker === '1') return null;
    field.dataset.vdVarPicker = '1';

    const wrap = document.createElement('div');
    wrap.className = 'vd-var-field-wrap';
    const shell = document.createElement('div');
    shell.className = 'vd-var-input-shell';

    const parent = field.parentNode;
    if (!parent) return null;
    parent.insertBefore(wrap, field);
    shell.appendChild(field);
    wrap.appendChild(shell);

    const braceBtn = document.createElement('button');
    braceBtn.type = 'button';
    braceBtn.className = 'vd-var-brace-btn';
    braceBtn.setAttribute('aria-label', 'Insert variable');
    braceBtn.setAttribute('aria-expanded', 'false');
    braceBtn.title = 'Insert variable';
    braceBtn.textContent = '{ }';
    shell.appendChild(braceBtn);

    const preview = document.createElement('div');
    preview.className = 'vd-var-preview';
    preview.setAttribute('aria-live', 'polite');
    wrap.appendChild(preview);

    braceBtn.addEventListener('click', (e) => {
      e.preventDefault();
      if (session && session.field === field) {
        closePopover();
        return;
      }
      field.focus();
      openPopover(field, catalogId, braceBtn, 'button', -1);
    });

    field.addEventListener('input', () => onFieldInput(field, catalogId, braceBtn, wrap));
    field.addEventListener('keydown', (ev) => onFieldKeyDown(ev, field, catalogId, braceBtn, wrap));
    field.addEventListener('click', () => {
      if (session && session.field === field && session.mode === 'autocomplete') {
        refreshAutocompleteSession();
      }
    });

    updatePreview(wrap, field, catalogId);
    return wrap;
  }

  function attach(fieldIdOrEl, catalogId) {
    const field =
      typeof fieldIdOrEl === 'string' ? document.getElementById(fieldIdOrEl) : fieldIdOrEl;
    return attachToField(field, catalogId);
  }

  function initDefaultPickers() {
    attach('counters-message-template', 'counter-message');
    attach('daily-checkin-chat-response', 'daily-checkin-chat');
    attach('daily-checkin-already-checked-message', 'daily-checkin-already');
    attach('alert-text', 'alert-text');
    attach('alert-tts-text', 'alert-tts');
    attach('speak-tts-text', 'speak-tts');
    attach('commercial-chat-message', 'commercial-chat');
    attach('raid-shoutout-template', 'raid-shoutout');
    attach('watch-streak-simple-text', 'watch-streak');
    attach('watch-streak-simple-chat', 'watch-streak');
    document.querySelectorAll('.ws-tier-text, .ws-tier-chat').forEach((el) => {
      attach(el, 'watch-streak');
    });
  }

  global.vdVariablePicker = {
    attach,
    attachToField,
    initDefaultPickers,
    closePopover,
    fillPreview,
    _catalogs: CATALOGS,
  };
})(window);