/**
 * Render pop-out section content into a mount element (used by box + legacy shells).
 */
(function (root) {
  const TITLES = {
    buttons: 'Buttons',
    chat: 'Twitch Chat',
    stats: 'Stream Stats',
    raven: 'Raven Replies',
    reminders: 'Reminders',
    events: 'Live Events',
  };

  function escapeHtml(s) {
    return String(s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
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

  /**
   * @param {object} entry
   * @param {HTMLElement} mount
   * @param {object} api popoutAPI
   */
  function createPopoutSection(entry, mount, api) {
    const id = entry.id;
    const state = {
      chatLines: [],
      ravenLines: [],
      eventItems: [],
      firedReminders: new Map(),
      talkTracker: null,
      buttonCatalog: { buttons: [], pages: 0 },
    };

    const MAX_CHAT = 150;

    function clearMount() {
      mount.innerHTML = '';
      mount.className = 'popout-section-mount';
    }

    async function renderButtons() {
      state.buttonCatalog = await api.listButtons();
      const c = entry.customization || {};
      const cols = Math.max(2, Math.min(6, c.gridCols || 3));
      const rows = c.gridRows || 3;
      const ids = Array.isArray(c.buttonIds) ? c.buttonIds : [];
      let list = state.buttonCatalog.buttons || [];
      if (ids.length) {
        const set = new Set(ids);
        list = list.filter((b) => set.has(b.id));
        list.sort((a, b) => ids.indexOf(a.id) - ids.indexOf(b.id));
      }
      list = list.slice(0, cols * rows);
      clearMount();
      mount.classList.add('popout-section-mount--buttons');
      const cardSize = typeof c.cardSize === 'number' ? c.cardSize : 88;
      mount.style.setProperty('--card-size', `${cardSize}px`);
      mount.style.setProperty('--popout-btn-cols', String(cols));
      const stage = document.createElement('div');
      stage.className = 'popout-buttons-stage';
      const grid = document.createElement('div');
      grid.id = `sound-grid-${id}`;
      grid.className = 'popout-sound-grid popout-sound-grid--fixed-cols';
      const showHotkeys = c.showHotkeys !== false;
      const createCard = root.vdPopoutDeckButtonCard && root.vdPopoutDeckButtonCard.createPopoutSoundCard;
      for (const b of list) {
        if (createCard) {
          grid.appendChild(
            createCard(b, {
              showHotkeys,
              onTrigger: (btn) => api.triggerButton({ buttonId: btn.id, label: btn.label }),
            }),
          );
        }
      }
      stage.appendChild(grid);
      mount.appendChild(stage);
      if (!list.length) {
        mount.innerHTML =
          '<p class="popout-empty-hint">No buttons selected. Configure in Pop-out Manager.</p>';
      }
    }

    function renderChatShell() {
      clearMount();
      mount.innerHTML = `<div class="chat-stream" id="chat-stream-${id}"></div>`;
    }

    function appendChat(evt) {
      const showTs = entry.customization && entry.customization.showTimestamps !== false;
      let el = document.getElementById(`chat-stream-${id}`);
      if (!el) renderChatShell();
      el = document.getElementById(`chat-stream-${id}`);
      const line = document.createElement('div');
      line.className = 'chat-line';
      const ts = showTs
        ? `<span class="chat-ts">${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>`
        : '';
      line.innerHTML = `${ts}<span class="chat-user">${escapeHtml(evt.user || 'anon')}</span>: ${escapeHtml(evt.message || '')}`;
      el.appendChild(line);
      state.chatLines.push(line);
      while (state.chatLines.length > MAX_CHAT) {
        const old = state.chatLines.shift();
        if (old && old.parentNode) old.parentNode.removeChild(old);
      }
      el.scrollTop = el.scrollHeight;
    }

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
      if (c.showFollowersStream !== false) rows.push(['Followers (stream)', session.followersThisStream ?? 0]);
      if (c.showSubsStream !== false) rows.push(['Subs (stream)', session.subsThisStream ?? 0]);
      if (c.showUptime !== false) rows.push(['Uptime', uptime]);
      if (c.showSubathon) rows.push(['Subathon', subathon]);
      if (c.showFollowersTotal) rows.push(['Followers (total)', followers ?? '—']);
      if (c.showSubsTotal) rows.push(['Subscribers', subs && subs.count != null ? subs.count : '—']);
      clearMount();
      mount.innerHTML = rows
        .map(
          ([k, v]) =>
            `<div class="stat-row"><span>${escapeHtml(k)}</span><strong>${escapeHtml(String(v))}</strong></div>`,
        )
        .join('');
    }

    function renderRavenShell() {
      clearMount();
      mount.innerHTML = `<button type="button" class="popout-btn popout-section-clear" data-section="${id}">Clear</button><div class="raven-scroll" id="raven-scroll-${id}"></div>`;
      mount.querySelector('.popout-section-clear').addEventListener('click', () => {
        state.ravenLines.length = 0;
        const sc = document.getElementById(`raven-scroll-${id}`);
        if (sc) sc.innerHTML = '';
      });
    }

    function pushRaven(text, source) {
      if (!document.getElementById(`raven-scroll-${id}`)) renderRavenShell();
      const max = (entry.customization && entry.customization.maxLines) || 200;
      const el = document.getElementById(`raven-scroll-${id}`);
      const line = document.createElement('div');
      line.className = 'raven-line';
      const ts = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      line.innerHTML = `<div style="font-size:10px;color:var(--text-tertiary)">${ts}${source ? ' · ' + escapeHtml(source) : ''}</div><div>${escapeHtml(text)}</div>`;
      el.appendChild(line);
      state.ravenLines.push(line);
      while (state.ravenLines.length > max) {
        const old = state.ravenLines.shift();
        if (old && old.parentNode) old.parentNode.removeChild(old);
      }
      el.scrollTop = el.scrollHeight;
    }

    function renderRemindersShell() {
      clearMount();
      mount.innerHTML = `<div class="reminder-feed" id="reminder-feed-${id}"></div>`;
    }

    function showReminder(item) {
      if (!document.getElementById(`reminder-feed-${id}`)) renderRemindersShell();
      const feed = document.getElementById(`reminder-feed-${id}`);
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
        const last = state.firedReminders.get(key) || 0;
        if (now - last >= mins * 60000) {
          state.firedReminders.set(key, now);
          showReminder(item);
        }
      }
    }

    function checkTalkingReminders() {
      const c = entry.customization || {};
      const items = c.items || [];
      const minPct = c.minTalkPercent != null ? c.minTalkPercent : 8;
      if (!state.talkTracker) {
        state.talkTracker = createTalkTimeTracker((c.vadWindowMinutes || 5) * 60000);
      }
      if (!state.talkTracker.isBelowTalkThreshold(minPct)) return;
      const now = Date.now();
      for (const item of items) {
        if (!item || item.triggerType !== 'talking') continue;
        const key = item.id || item.text;
        const last = state.firedReminders.get(key) || 0;
        if (now - last < 120000) continue;
        state.firedReminders.set(key, now);
        showReminder(item);
      }
    }

    function renderEventsShell() {
      clearMount();
      mount.innerHTML = `<div class="event-feed" id="event-feed-${id}"></div>`;
    }

    function pushEvent(evt) {
      const typeKey = normalizeEventType(evt);
      const types = (entry.customization && entry.customization.types) || {};
      const conf = types[typeKey];
      if (conf && conf.show === false) return;
      if (!document.getElementById(`event-feed-${id}`)) renderEventsShell();
      const feed = document.getElementById(`event-feed-${id}`);
      const div = document.createElement('div');
      div.className = 'event-item' + (conf && conf.style === 'compact' ? ' style-compact' : '');
      div.textContent = formatEvent(evt);
      feed.insertBefore(div, feed.firstChild);
      state.eventItems.unshift(div);
      const max = (entry.customization && entry.customization.maxItems) || 80;
      while (state.eventItems.length > max) {
        const old = state.eventItems.pop();
        if (old && old.parentNode) old.parentNode.removeChild(old);
      }
    }

    function onMicSample(s) {
      if (id !== 'reminders') return;
      const c = entry.customization || {};
      const threshold = typeof c.vadThreshold === 'number' ? c.vadThreshold : 0.018;
      if (!state.talkTracker) state.talkTracker = createTalkTimeTracker((c.vadWindowMinutes || 5) * 60000);
      const active = typeof s.active === 'boolean' ? s.active : Number(s.rms) >= threshold;
      state.talkTracker.addSample(s.rms, active, s.t);
    }

    async function render() {
      switch (id) {
        case 'buttons':
          await renderButtons();
          break;
        case 'chat':
          renderChatShell();
          break;
        case 'stats':
          await renderStats();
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
          clearMount();
          mount.textContent = 'Unknown section';
      }
    }

    function tick() {
      if (id === 'stats') void renderStats();
      if (id === 'reminders') {
        checkIntervalReminders();
        checkTalkingReminders();
      }
    }

    return {
      id,
      title: TITLES[id] || id,
      render,
      tick,
      appendChat,
      pushRaven,
      pushEvent,
      onMicSample,
      refreshButtons: () => (id === 'buttons' ? renderButtons() : undefined),
    };
  }

  root.vdPopoutSections = { createPopoutSection, TITLES };
})(typeof window !== 'undefined' ? window : null);