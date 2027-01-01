/* global normalizeChatOverlayStyle, DEFAULT_CHAT_OVERLAY_STYLE */
(function bootstrapStyle() {
  try {
    const params = new URLSearchParams(location.search);
    const style = normalizeChatOverlayStyle(params.get('style') || DEFAULT_CHAT_OVERLAY_STYLE);
    document.body.dataset.style = style;
    const sheet = document.getElementById('cg-style-sheet');
    if (sheet) sheet.href = `/chat-games-styles/${style}.css`;
  } catch (e) { console.warn(e); }
})();

/* global window, document, WebSocket */
(function () {
  'use strict';

  let reconnectTimer = null;
  const MAX_ROWS = 24;

  function $(id) {
    return document.getElementById(id);
  }

  function wsUrl() {
    const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
    return `${proto}//${location.host}`;
  }

  function escapeHtml(s) {
    return String(s || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function platformClass(platform) {
    return platform === 'tiktok' ? 'tiktok' : platform === 'youtube' ? 'youtube' : 'twitch';
  }

  function avatarColor(name) {
    const palette = ['#c4b5fd', '#f9a8d4', '#7dd3fc', '#a7f3d0', '#fde68a', '#fdba74', '#bae6fd', '#d9f99d'];
    let h = 0;
    const s = String(name || 'u');
    for (let i = 0; i < s.length; i += 1) h = (h + s.charCodeAt(i) * (i + 1)) % palette.length;
    return palette[h];
  }

  function renderFeed(messages) {
    const feed = $('cc-feed');
    if (!feed) return;
    feed.innerHTML = '';
    (messages || []).slice(-MAX_ROWS).forEach((m) => {
      const p = platformClass(m.platform);
      const superChat = m.gift && (m.gift.type === 'superchat' || m.gift.type === 'supersticker');
      const row = document.createElement('div');
      row.className = `msg ${p}${superChat ? ' super' : ''} cc-row`;
      const initial = String(m.displayName || m.user || '?').slice(0, 1).toUpperCase();
      if (superChat) {
        const amount = m.gift.amount != null ? `$${(Number(m.gift.amount)||0).toFixed(2)}` : '';
        row.innerHTML = `<span class="avatar" style="background:${avatarColor(m.displayName)}">${escapeHtml(initial)}</span><div class="body"><div class="super-head"><div class="who"><span class="badge ${p}"></span><b class="user">${escapeHtml(m.displayName || m.user)}</b></div><span class="amount"><span class="super-label">SUPER CHAT</span> ${escapeHtml(amount)}</span></div><div class="text">${escapeHtml(m.message)}</div></div>`;
      } else {
        row.innerHTML = `<span class="avatar" style="background:${avatarColor(m.displayName)}">${escapeHtml(initial)}</span><div class="body"><span class="who"><span class="badge ${p}"></span><b class="user">${escapeHtml(m.displayName || m.user)}</b></span><span class="text">${escapeHtml(m.message)}</span></div>`;
      }
      feed.appendChild(row);
    });
  }

  function renderStatus(status) {
    if (!status) return;
    const err = $('cc-tiktok-error');
    const tiktok = status.tiktok || {};
    if (tiktok.status === 'error' || (tiktok.status === 'reconnecting' && tiktok.error)) {
      err.classList.remove('hidden');
      err.textContent = tiktok.error || 'TikTok connection error';
    } else {
      err.classList.add('hidden');
    }
  }

  function connect() {
    try {
      const ws = new WebSocket(wsUrl());
      ws.onopen = () => {
        try {
          ws.send(JSON.stringify({ type: 'chatGamesSubscribe' }));
        } catch {
          /* ignore */
        }
      };
      ws.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data);
          if (data.type === 'chatGamesStatus') renderStatus(data.data);
          if (data.type === 'chatGamesChat') renderFeed(data.data && data.data.feed);
        } catch (err) {
          console.error('Combined Chat overlay parse error', err);
        }
      };
      ws.onclose = () => {
        reconnectTimer = setTimeout(connect, 2500);
      };
    } catch {
      reconnectTimer = setTimeout(connect, 2500);
    }
  }

  connect();
})();
