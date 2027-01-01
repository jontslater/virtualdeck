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

  function platformBadge(platform) {
    const p =
      platform === 'tiktok' ? 'tiktok' : platform === 'youtube' ? 'youtube' : 'twitch';
    return `<span class="cc-badge ${p}">${p}</span>`;
  }

  function renderFeed(messages) {
    const feed = $('cc-feed');
    if (!feed) return;
    feed.innerHTML = '';
    (messages || []).slice(-MAX_ROWS).forEach((m) => {
      const row = document.createElement('div');
      row.className = 'cc-row';
      row.innerHTML = `${platformBadge(m.platform)}<span class="name">${escapeHtml(
        m.displayName || m.user,
      )}</span>: ${escapeHtml(m.message)}`;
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
