/* global window, document, WebSocket */
(function () {
  'use strict';

  let ws = null;
  let reconnectTimer = null;

  function $(id) {
    return document.getElementById(id);
  }

  function wsUrl() {
    const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
    return `${proto}//${location.host}`;
  }

  function platformBadge(platform) {
    const p = platform === 'tiktok' ? 'tiktok' : 'twitch';
    return `<span class="cg-badge ${p}">${p}</span>`;
  }

  function renderWordGame(state) {
    if (!state) return;
    const statusEl = $('cg-round-status');
    const sub = $('cg-sub');
    const list = $('cg-top-guesses');
    const winner = $('cg-winner');
    const secret = $('cg-secret');

    const status = state.status || 'idle';
    statusEl.textContent = status;
    if (status === 'preparing') sub.textContent = 'Preparing semantic rankings…';
    else if (status === 'active') sub.textContent = 'Type a single word in chat to guess.';
    else if (status === 'revealed') sub.textContent = 'Round revealed.';
    else sub.textContent = 'Waiting for the streamer to start a round…';

    list.innerHTML = '';
    (state.topGuesses || []).forEach((g) => {
      const li = document.createElement('li');
      li.innerHTML = `
        <span class="cg-rank">#${g.rank}</span>
        <span class="cg-word">${escapeHtml(g.word)}</span>
        <span class="cg-meta">${escapeHtml(g.displayName || g.user)}${platformBadge(g.platform)}</span>
      `;
      list.appendChild(li);
    });

    if (state.winner) {
      winner.classList.remove('hidden');
      winner.textContent = `Winner: ${state.winner.displayName || state.winner.user} — ${state.winner.word}`;
    } else {
      winner.classList.add('hidden');
    }

    if (state.secretRevealed) {
      secret.classList.remove('hidden');
      secret.textContent = `Secret: ${state.secretRevealed}`;
    } else {
      secret.classList.add('hidden');
    }
  }

  function renderFeed(messages) {
    const feed = $('cg-feed');
    feed.innerHTML = '';
    (messages || []).slice(-18).forEach((m) => {
      const row = document.createElement('div');
      row.className = 'cg-feed-row';
      row.innerHTML = `${platformBadge(m.platform)} <span class="name">${escapeHtml(m.displayName || m.user)}</span>: ${escapeHtml(m.message)}`;
      feed.appendChild(row);
    });
  }

  function renderStatus(status) {
    if (!status) return;
    if (status.featureDisplayName) {
      $('cg-brand').textContent = status.featureDisplayName;
      document.title = `${status.featureDisplayName} Overlay`;
    }
    const err = $('cg-tiktok-error');
    const tiktok = status.tiktok || {};
    if (tiktok.status === 'error' || (tiktok.status === 'reconnecting' && tiktok.error)) {
      err.classList.remove('hidden');
      err.textContent = tiktok.error || 'TikTok connection error';
    } else {
      err.classList.add('hidden');
    }
    if (status.wordGame) renderWordGame(status.wordGame);
  }

  function escapeHtml(s) {
    return String(s || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function connect() {
    try {
      ws = new WebSocket(wsUrl());
      ws.onopen = () => {
        try {
          ws.send(JSON.stringify({ type: 'chatGamesSubscribe' }));
        } catch {
          // ignore
        }
      };
      ws.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data);
          if (data.type === 'chatGamesStatus') renderStatus(data.data);
          if (data.type === 'chatGamesWordGame') renderWordGame(data.data);
          if (data.type === 'chatGamesChat') renderFeed(data.data && data.data.feed);
        } catch (err) {
          console.error('Chat Games overlay parse error', err);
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
