(function () {
  const params = new URLSearchParams(location.search);
  const popoutId = params.get('id') || window.__VD_POPOUT_ID__ || 'chat';
  const api = window.popoutAPI;
  const root = document.getElementById('root');
  const body = document.getElementById('body');
  const titleLabel = document.getElementById('title-label');

  const TITLES = {
    buttons: 'Buttons',
    chat: 'Twitch Chat',
    stats: 'Stream Stats',
    raven: 'Raven Replies',
    reminders: 'Reminders',
    events: 'Live Events',
  };

  let entry = null;
  let config = null;

  function escapeHtml(s) {
    return String(s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  }

  function applyEntryStyles(e) {
    entry = e;
    if (!e) return;
    root.classList.toggle('compact', !!e.compact);
    root.style.opacity = String(typeof e.opacity === 'number' ? e.opacity : 0.92);
    document.documentElement.style.setProperty('--popout-font-size', `${e.fontSize || 13}px`);
    titleLabel.textContent = TITLES[popoutId] || popoutId;
  }

  async function refreshConfig() {
    config = await api.getConfig();
    const e = config.entries.find((x) => x.id === popoutId);
    applyEntryStyles(e);
    render();
  }

  // —— Buttons ——
  let buttonCatalog = { buttons: [], pages: 0 };

  async function renderButtons() {
    buttonCatalog = await api.listButtons();
    const c = entry.customization || {};
    const cols = c.gridCols || 3;
    const rows = c.gridRows || 3;
    const ids = Array.isArray(c.buttonIds) ? c.buttonIds : [];
    let list = buttonCatalog.buttons || [];
    if (ids.length) {
      const set = new Set(ids);
      list = list.filter((b) => set.has(b.id));
      list.sort((a, b) => ids.indexOf(a.id) - ids.indexOf(b.id));
    }
    const max = cols * rows;
    list = list.slice(0, max);
    body.innerHTML = `<div class="popout-grid" style="grid-template-columns:repeat(${cols},1fr)"></div>`;
    const grid = body.querySelector('.popout-grid');
    const showHotkeys = c.showHotkeys !== false;
    for (const b of list) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'popout-btn';
      const label = document.createElement('span');
      label.className = 'popout-btn-label';
      label.textContent = b.label || b.id;
      btn.appendChild(label);
      const hkText = b.hotkey && String(b.hotkey).trim();
      if (showHotkeys && hkText) {
        const hk = document.createElement('span');
        hk.className = 'sound-hotkey popout-btn-hotkey';
        hk.title = hkText;
        hk.textContent = hkText;
        btn.appendChild(hk);
      }
      btn.addEventListener('click', () => api.triggerButton({ buttonId: b.id, label: b.label }));
      grid.appendChild(btn);
    }
    if (!list.length) {
      body.innerHTML = '<p style="color:var(--text-secondary)">No buttons selected. Configure in Pop-out Manager.</p>';
    }
  }

  // —— Chat ——
  const chatLines = [];
  const MAX_CHAT = 150;

  function renderChat() {
    body.innerHTML = '<div id="chat-stream"></div>';
  }

  function appendChat(evt) {
    const showTs = entry.customization && entry.customization.showTimestamps !== false;
    const container = document.getElementById('chat-stream') || body;
    if (!document.getElementById('chat-stream')) renderChat();
    const el = document.getElementById('chat-stream');
    const line = document.createElement('div');
    line.className = 'chat-line';
    const ts = showTs
      ? `<span class="chat-ts">${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>`
      : '';
    line.innerHTML = `${ts}<span class="chat-user">${escapeHtml(evt.user || 'anon')}</span>: ${escapeHtml(evt.message || '')}`;
    el.appendChild(line);
    chatLines.push(line);
    while (chatLines.length > MAX_CHAT) {
      const old = chatLines.shift();
      if (old && old.parentNode) old.parentNode.removeChild(old);
    }
    el.scrollTop = el.scrollHeight;
  }

  // —— Stats ——
  async function renderStats() {
    const c = entry.customization || {};
    const [live, viewers, followers, subs, session] = await Promise.all([
      api.isStreamLive(),
      api.getViewerCount(),
      api.getFollowerCount(),
      api.getSubscriberStats(),
      api.getStreamStats(),
    ]);
    const uptimeMs = session.uptimeMs || 0;
    const h = Math.floor(uptimeMs / 3600000);
    const m = Math.floor((uptimeMs % 3600000) / 60000);
    const uptime = live ? (h > 0 ? `${h}h ${m}m` : `${m}m`) : '—';
    let subathon = '—';
    if (c.showSubathon && c.subathonEndIso) {
      const end = Date.parse(c.subathonEndIso);
      if (!Number.isNaN(end)) {
        const left = end - Date.now();
        if (left <= 0) subathon = 'Ended';
        else {
          const hrs = Math.floor(left / 3600000);
          const mins = Math.floor((left % 3600000) / 60000);
          subathon = `${hrs}h ${mins}m left`;
        }
      }
    }
    const rows = [];
    if (c.showViewers !== false) rows.push(['Viewers', viewers != null ? viewers : '—']);
    if (c.showFollowersStream !== false)
      rows.push(['Followers (stream)', session.followersThisStream ?? 0]);
    if (c.showSubsStream !== false) rows.push(['Subs (stream)', session.subsThisStream ?? 0]);
    if (c.showUptime !== false) rows.push(['Uptime', uptime]);
    if (c.showSubathon) rows.push(['Subathon', subathon]);
    if (c.showFollowersTotal) rows.push(['Followers (total)', followers ?? '—']);
    if (c.showSubsTotal) rows.push(['Subscribers', subs && subs.count != null ? subs.count : '—']);

    body.innerHTML = rows
      .map(
        ([k, v]) =>
          `<div class="stat-row"><span>${escapeHtml(k)}</span><strong>${escapeHtml(String(v))}</strong></div>`,
      )
      .join('');
  }

  // —— Raven ——
  const ravenLines = [];

  function renderRavenShell() {
    body.innerHTML =
      '<button type="button" class="popout-btn" id="raven-clear" style="margin-bottom:8px;width:100%">Clear</button><div id="raven-scroll"></div>';
    document.getElementById('raven-clear').addEventListener('click', () => {
      ravenLines.length = 0;
      document.getElementById('raven-scroll').innerHTML = '';
    });
  }

  function pushRaven(text, source) {
    if (!document.getElementById('raven-scroll')) renderRavenShell();
    const max = (entry.customization && entry.customization.maxLines) || 200;
    const el = document.getElementById('raven-scroll');
    const line = document.createElement('div');
    line.className = 'raven-line';
    const ts = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    line.innerHTML = `<div style="font-size:10px;color:var(--text-tertiary)">${ts}${source ? ' · ' + escapeHtml(source) : ''}</div><div>${escapeHtml(text)}</div>`;
    el.appendChild(line);
    ravenLines.push(line);
    while (ravenLines.length > max) {
      const old = ravenLines.shift();
      if (old && old.parentNode) old.parentNode.removeChild(old);
    }
    el.scrollTop = el.scrollHeight;
  }

  // —— Reminders ——
  function createTalkTimeTracker(windowMs) {
    const samples = [];
    const ms = Math.max(60000, windowMs || 300000);
    function prune(now) {
      const cutoff = now - ms;
      while (samples.length && samples[0].t < cutoff) samples.shift();
    }
    return {
      addSample(rms, active, now = Date.now()) {
        prune(now);
        samples.push({ t: now, rms: Number(rms) || 0, active: !!active });
      },
      talkPercent() {
        const now = Date.now();
        prune(now);
        if (!samples.length) return 0;
        return (samples.filter((s) => s.active).length / samples.length) * 100;
      },
      isBelowTalkThreshold(minTalkPercent) {
        return this.talkPercent() < Number(minTalkPercent);
      },
    };
  }

  let talkTracker = null;
  const firedReminders = new Map();

  function renderRemindersShell() {
    body.innerHTML = '<div id="reminder-feed"></div>';
  }

  function showReminder(item) {
    if (!document.getElementById('reminder-feed')) renderRemindersShell();
    const feed = document.getElementById('reminder-feed');
    const div = document.createElement('div');
    div.className = 'reminder-banner';
    div.textContent = item.text || 'Reminder';
    if (item.style === 'bold') div.style.fontWeight = '700';
    feed.appendChild(div);
  }

  function checkIntervalReminders() {
    const items = (entry.customization && entry.customization.items) || [];
    const now = Date.now();
    for (const item of items) {
      if (!item || item.triggerType !== 'interval') continue;
      const mins = Number(item.intervalMinutes) || 0;
      if (mins <= 0) continue;
      const key = item.id || item.text;
      const last = firedReminders.get(key) || 0;
      if (now - last >= mins * 60000) {
        firedReminders.set(key, now);
        showReminder(item);
      }
    }
  }

  function checkTalkingReminders() {
    const c = entry.customization || {};
    const items = c.items || [];
    const minPct = c.minTalkPercent != null ? c.minTalkPercent : 8;
    if (!talkTracker) {
      talkTracker = typeof createTalkTimeTracker === 'function'
        ? createTalkTimeTracker((c.vadWindowMinutes || 5) * 60000)
        : null;
    }
    if (!talkTracker || !talkTracker.isBelowTalkThreshold(minPct)) return;
    const now = Date.now();
    for (const item of items) {
      if (!item || item.triggerType !== 'talking') continue;
      const key = item.id || item.text;
      const last = firedReminders.get(key) || 0;
      if (now - last < 120000) continue;
      firedReminders.set(key, now);
      showReminder(item);
    }
  }

  // —— Events ——
  const eventItems = [];

  function normalizeEventType(evt) {
    const t = evt.type || '';
    if (t.includes('follow')) return 'follow';
    if (t.includes('subscribe') && t.includes('gift')) return 'gift';
    if (t.includes('subscribe')) return 'subscribe';
    if (t.includes('cheer')) return 'cheer';
    if (t.includes('raid')) return 'raid';
    if (t.includes('reward_redemption') || t.includes('channel_points')) return 'redeem';
    return 'other';
  }

  function formatEvent(evt) {
    const type = normalizeEventType(evt);
    const e = evt.event || {};
    const user = e.user_name || e.user_login || e.from_broadcaster_user_name || 'Someone';
    switch (type) {
      case 'follow':
        return `${user} followed`;
      case 'subscribe':
        return `${user} subscribed`;
      case 'gift':
        return `${user} gifted subs`;
      case 'cheer':
        return `${user} cheered ${e.bits || ''} bits`;
      case 'raid':
        return `${user} raided with ${e.viewers || '?'} viewers`;
      case 'redeem':
        return `${user} redeemed ${e.reward?.title || 'a reward'}`;
      default:
        return `${evt.type || 'event'}`;
    }
  }

  function renderEventsShell() {
    body.innerHTML = '<div id="event-feed"></div>';
  }

  function pushEvent(evt) {
    const typeKey = normalizeEventType(evt);
    const types = (entry.customization && entry.customization.types) || {};
    const conf = types[typeKey];
    if (conf && conf.show === false) return;
    if (!document.getElementById('event-feed')) renderEventsShell();
    const feed = document.getElementById('event-feed');
    const div = document.createElement('div');
    div.className = 'event-item' + (conf && conf.style === 'compact' ? ' style-compact' : '');
    div.textContent = formatEvent(evt);
    feed.insertBefore(div, feed.firstChild);
    eventItems.unshift(div);
    const max = (entry.customization && entry.customization.maxItems) || 80;
    while (eventItems.length > max) {
      const old = eventItems.pop();
      if (old && old.parentNode) old.parentNode.removeChild(old);
    }
  }

  function render() {
    if (!entry) return;
    switch (popoutId) {
      case 'buttons':
        void renderButtons();
        break;
      case 'chat':
        renderChat();
        break;
      case 'stats':
        void renderStats();
        break;
      case 'raven':
        renderRavenShell();
        break;
      case 'reminders':
        renderRemindersShell();
        break;
      case 'events':
        renderEventsShell();
        break;
      default:
        body.textContent = 'Unknown pop-out';
    }
  }

  document.getElementById('btn-min').addEventListener('click', () => api.minimize());
  document.getElementById('btn-close').addEventListener('click', () => api.closeSelf());

  api.onTwitchChatEvent((evt) => {
    if (popoutId === 'chat' && evt) appendChat(evt);
  });
  api.onTwitchEventSub((evt) => {
    if (popoutId === 'events' && evt) pushEvent(evt);
  });
  api.onRavenReply((p) => {
    if (popoutId === 'raven' && p && p.text) pushRaven(p.text, p.source);
  });
  api.onMicSample((s) => {
    if (popoutId !== 'reminders' || !talkTracker) return;
    const c = entry.customization || {};
    const threshold = typeof c.vadThreshold === 'number' ? c.vadThreshold : 0.018;
    const active =
      typeof s.active === 'boolean' ? s.active : Number(s.rms) >= threshold;
    talkTracker.addSample(s.rms, active, s.t);
  });
  api.onThemeChange((theme) => {
    document.documentElement.setAttribute('data-theme', theme);
    try {
      localStorage.setItem('vdTheme', theme);
    } catch (e) {}
  });
  api.onPopoutsConfigChanged(() => {
    void refreshConfig();
  });
  if (typeof api.onRefreshUi === 'function') {
    api.onRefreshUi(() => {
      if (popoutId === 'buttons') void renderButtons();
    });
  }

  setInterval(() => {
    if (popoutId === 'stats') void renderStats();
    if (popoutId === 'reminders') {
      checkIntervalReminders();
      checkTalkingReminders();
    }
  }, 5000);

  void refreshConfig();
})();