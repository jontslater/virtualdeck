/* global window, document, WebSocket */
(function () {
  'use strict';

  let reconnectTimer = null;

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
    return `<span class="lb-badge ${p}">${p}</span>`;
  }

  function renderLeaderboard(board) {
    const list = $('lb-list');
    const empty = $('lb-empty');
    if (!list) return;
    const top = (board && board.top) || (Array.isArray(board) ? board : []) || [];
    list.innerHTML = '';
    if (!top.length) {
      if (empty) empty.classList.remove('hidden');
      return;
    }
    if (empty) empty.classList.add('hidden');
    top.forEach((row) => {
      const li = document.createElement('li');
      li.innerHTML = `
        <span class="lb-rank">#${row.rank}</span>
        <span class="lb-name">${escapeHtml(row.displayName || row.user)}${platformBadge(row.platform)}</span>
        <span class="lb-wins">${row.wins} win${row.wins === 1 ? '' : 's'}</span>
      `;
      list.appendChild(li);
    });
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
          if (data.type === 'chatGamesStatus' && data.data && data.data.leaderboard) {
            renderLeaderboard(data.data.leaderboard);
          }
          if (data.type === 'chatGamesLeaderboard') renderLeaderboard(data.data);
          if (data.type === 'chatGamesWordGame' && data.data && data.data.leaderboard) {
            renderLeaderboard(data.data.leaderboard);
          }
        } catch (err) {
          console.error('Leaderboard overlay parse error', err);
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
