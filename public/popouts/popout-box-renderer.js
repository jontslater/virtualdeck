(function () {
  const api = window.popoutAPI;
  const statsStrip = document.getElementById('box-stats-strip');
  const ravenPane = document.getElementById('box-raven');
  const feedEl = document.getElementById('box-feed');
  const buttonsEl = document.getElementById('box-buttons');
  const pinBtn = document.getElementById('btn-pin');

  let config = null;
  const feedNodes = [];
  const ravenNodes = [];
  const MAX_FEED = 200;
  const MAX_RAVEN = 120;
  let firedReminders = new Map();
  let talkTracker = null;
  let demoStatsPinned = false;

  function escapeHtml(s) {
    return String(s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  }

  function entry(id) {
    if (!config || !config.entries) return null;
    return config.entries.find((e) => e.id === id) || null;
  }

  function isOn(id) {
    const e = entry(id);
    return !!(e && e.enabled);
  }

  function customize(id) {
    const e = entry(id);
    return (e && e.customization) || {};
  }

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

  function trimFeed() {
    while (feedNodes.length > MAX_FEED) {
      const old = feedNodes.shift();
      if (old && old.parentNode) old.parentNode.removeChild(old);
    }
  }

  function scrollFeed() {
    if (feedEl) feedEl.scrollTop = feedEl.scrollHeight;
  }

  function appendFeedLine(kind, html) {
    if (!feedEl) return;
    if (kind === 'chat' && !isOn('chat')) return;
    if (kind === 'event' && !isOn('events')) return;
    if (kind === 'reminder' && !isOn('reminders')) return;

    const line = document.createElement('div');
    line.className = `popout-feed-line popout-feed-line--${kind}`;
    line.innerHTML = html;
    feedEl.appendChild(line);
    feedNodes.push(line);
    trimFeed();
    scrollFeed();
  }

  function appendChat(evt) {
    const c = customize('chat');
    const showTs = c.showTimestamps !== false;
    const ts = showTs
      ? `<span class="popout-feed-ts">${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>`
      : '';
    appendFeedLine(
      'chat',
      `${ts}<span class="popout-feed-user">${escapeHtml(evt.user || 'anon')}</span><span class="popout-feed-msg">${escapeHtml(evt.message || '')}</span>`,
    );
  }

  function appendEvent(evt) {
    const types = customize('events').types || {};
    const typeKey = normalizeEventType(evt);
    const conf = types[typeKey];
    if (conf && conf.show === false) return;
    const text = formatEvent(evt);
    appendFeedLine(
      'event',
      `<span class="popout-feed-event-label">Event</span> ${escapeHtml(text)}`,
    );
  }

  function appendReminder(text) {
    appendFeedLine(
      'reminder',
      `<span class="popout-feed-reminder-badge">Streamer only</span> ${escapeHtml(text || 'Reminder')}`,
    );
  }

  function pushRaven(text, source) {
    if (!ravenPane || !isOn('raven')) return;
    const max = customize('raven').maxLines || 200;
    const line = document.createElement('div');
    line.className = 'popout-raven-line';
    const ts = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    line.innerHTML = `<div class="popout-raven-meta">${ts}${source ? ' · ' + escapeHtml(source) : ''}</div><div class="popout-raven-text">${escapeHtml(text)}</div>`;
    ravenPane.appendChild(line);
    ravenNodes.push(line);
    while (ravenNodes.length > max) {
      const old = ravenNodes.shift();
      if (old && old.parentNode) old.parentNode.removeChild(old);
    }
    ravenPane.scrollTop = ravenPane.scrollHeight;
  }

  async function renderStats() {
    if (!statsStrip) return;
    if (demoStatsPinned) return;
    if (!isOn('stats')) {
      statsStrip.classList.add('popout-box-stats--hidden');
      statsStrip.innerHTML = '';
      return;
    }
    statsStrip.classList.remove('popout-box-stats--hidden');
    const c = customize('stats');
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
    const pills = [];
    if (c.showViewers !== false) pills.push(['Viewers', viewers != null ? viewers : 0]);
    if (c.showFollowersStream !== false) {
      pills.push(['Followers', session.followersThisStream ?? 0]);
    }
    if (c.showSubsStream !== false) pills.push(['Subs', session.subsThisStream ?? 0]);
    if (c.showUptime !== false) pills.push(['Uptime', uptime]);
    if (c.showFollowersTotal) pills.push(['Followers Σ', followers ?? '—']);
    if (c.showSubsTotal) pills.push(['Subs Σ', subs && subs.count != null ? subs.count : '—']);

    statsStrip.innerHTML = pills
      .map(
        ([label, val]) =>
          `<div class="popout-stat-pill"><span class="popout-stat-value">${escapeHtml(String(val))}</span><span class="popout-stat-label">${escapeHtml(label)}</span></div>`,
      )
      .join('');
  }

  async function renderButtons() {
    if (!buttonsEl) return;
    if (!isOn('buttons')) {
      buttonsEl.classList.add('popout-box-buttons--hidden');
      buttonsEl.innerHTML = '';
      return;
    }
    buttonsEl.classList.remove('popout-box-buttons--hidden');
    const c = customize('buttons');
    const catalog = await api.listButtons();
    const ids = Array.isArray(c.buttonIds) ? c.buttonIds : [];
    let list = catalog.buttons || [];
    if (ids.length) {
      const set = new Set(ids);
      list = list.filter((b) => set.has(b.id));
      list.sort((a, b) => ids.indexOf(a.id) - ids.indexOf(b.id));
    }
    const cardSize = typeof c.cardSize === 'number' ? c.cardSize : 88;
    buttonsEl.style.setProperty('--card-size', `${cardSize}px`);
    buttonsEl.innerHTML = '';
    const row = document.createElement('div');
    row.className = 'popout-box-buttons-row';
    const createCard = window.vdPopoutDeckButtonCard && window.vdPopoutDeckButtonCard.createPopoutSoundCard;
    const showHotkeys = c.showHotkeys !== false;
    for (const b of list) {
      if (createCard) {
        row.appendChild(
          createCard(b, {
            showHotkeys,
            onTrigger: (btn) => api.triggerButton({ buttonId: btn.id, label: btn.label }),
          }),
        );
      }
    }
    buttonsEl.appendChild(row);
  }

  function syncLayoutVisibility() {
    const root = document.getElementById('root');
    if (root) {
      root.classList.toggle('popout-root--no-raven', !isOn('raven'));
      root.classList.toggle('popout-root--no-stats', !isOn('stats'));
    }
    if (ravenPane) ravenPane.classList.toggle('popout-box-raven--hidden', !isOn('raven'));
    if (feedEl) {
      const showFeed = isOn('chat') || isOn('events') || isOn('reminders');
      feedEl.classList.toggle('popout-box-feed--hidden', !showFeed);
    }
  }

  async function fullRender() {
    syncLayoutVisibility();
    await renderStats();
    await renderButtons();
  }

  function checkIntervalReminders() {
    if (!isOn('reminders')) return;
    const items = customize('reminders').items || [];
    const now = Date.now();
    for (const item of items) {
      if (!item || item.triggerType !== 'interval') continue;
      const mins = Number(item.intervalMinutes) || 0;
      if (mins <= 0) continue;
      const key = item.id || item.text;
      const last = firedReminders.get(key) || 0;
      if (now - last >= mins * 60000) {
        firedReminders.set(key, now);
        appendReminder(item.text || 'Reminder');
      }
    }
  }

  function checkTalkingReminders() {
    if (!isOn('reminders')) return;
    const c = customize('reminders');
    const items = c.items || [];
    const minPct = c.minTalkPercent != null ? c.minTalkPercent : 8;
    if (!talkTracker) talkTracker = createTalkTimeTracker((c.vadWindowMinutes || 5) * 60000);
    if (!talkTracker.isBelowTalkThreshold(minPct)) return;
    const now = Date.now();
    for (const item of items) {
      if (!item || item.triggerType !== 'talking') continue;
      const key = item.id || item.text;
      const last = firedReminders.get(key) || 0;
      if (now - last < 120000) continue;
      firedReminders.set(key, now);
      appendReminder(item.text || 'Remember to talk!');
    }
  }

  function applyPinUi(pinned) {
    if (!pinBtn) return;
    const on = pinned !== false;
    pinBtn.setAttribute('aria-pressed', on ? 'true' : 'false');
    pinBtn.classList.toggle('popout-pin-btn--off', !on);
    pinBtn.title = on ? 'Pinned on top (click to unpin)' : 'Unpinned (click to pin on top)';
    pinBtn.textContent = on ? '📌' : '📍';
  }

  async function togglePin() {
    const currentlyPinned = config && config.dockPinnedOnTop !== false;
    if (typeof api.setDockPinned === 'function') {
      const updated = await api.setDockPinned(!currentlyPinned);
      if (updated) config = updated;
      applyPinUi(updated.dockPinnedOnTop);
    }
  }

  function dispatchConfig(payload) {
    if (!payload || !payload.entries) return;
    config = payload;
    applyPinUi(config.dockPinnedOnTop);
    void fullRender();
  }

  /** Demo/mock content for screenshots and local testing */
  function injectDemoFeed() {
    demoStatsPinned = true;
    if (feedEl) {
      feedEl.innerHTML = '';
      feedNodes.length = 0;
    }
    if (ravenPane && isOn('raven')) {
      ravenPane.innerHTML = '';
      ravenNodes.length = 0;
    }
    appendChat({ user: 'twitchViewer', message: 'Hey streamer, loving the vibe!' });
    appendEvent({
      type: 'channel.follow',
      event: { user_name: 'NewFan42' },
    });
    appendReminder('Remember to talk!');
    pushRaven('Sure — here is a short reply for chat.', 'Raven');
    if (statsStrip && isOn('stats')) {
      statsStrip.classList.remove('popout-box-stats--hidden');
      statsStrip.innerHTML = [
        ['12', 'Viewers'],
        ['3', 'Followers'],
        ['1', 'Subs'],
      ]
        .map(
          ([val, label]) =>
            `<div class="popout-stat-pill"><span class="popout-stat-value">${val}</span><span class="popout-stat-label">${label}</span></div>`,
        )
        .join('');
    }
  }

  document.getElementById('btn-min')?.addEventListener('click', () => api.minimize());
  document.getElementById('btn-close')?.addEventListener('click', () => api.closeSelf());
  pinBtn?.addEventListener('click', () => {
    void togglePin();
  });

  api.onPopoutsConfigChanged((p) => dispatchConfig(p));
  api.onTwitchChatEvent((evt) => {
    if (evt) appendChat(evt);
  });
  api.onTwitchEventSub((evt) => {
    if (evt) appendEvent(evt);
  });
  api.onRavenReply((p) => {
    if (p && p.text) pushRaven(p.text, p.source);
  });
  api.onMicSample((s) => {
    if (!isOn('reminders')) return;
    const c = customize('reminders');
    const threshold = typeof c.vadThreshold === 'number' ? c.vadThreshold : 0.018;
    if (!talkTracker) talkTracker = createTalkTimeTracker((c.vadWindowMinutes || 5) * 60000);
    const active = typeof s.active === 'boolean' ? s.active : Number(s.rms) >= threshold;
    talkTracker.addSample(s.rms, active, s.t);
  });
  if (typeof api.onRefreshUi === 'function') {
    api.onRefreshUi(() => void renderButtons());
  }

  api.getConfig().then((c) => {
    config = c;
    applyPinUi(c.dockPinnedOnTop);
    return fullRender();
  });

  setInterval(() => {
    void renderStats();
    checkIntervalReminders();
    checkTalkingReminders();
  }, 5000);

  window.vdPopoutBox = { injectDemoFeed, appendChat, appendEvent, appendReminder, pushRaven, renderStats };
})();