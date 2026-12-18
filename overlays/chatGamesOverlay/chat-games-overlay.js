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

  function platformBadge(platform) {
    const p = platform === 'tiktok' ? 'tiktok' : 'twitch';
    return `<span class="cg-badge ${p}">${p}</span>`;
  }

  function escapeHtml(s) {
    return String(s || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function formatMmSs(totalSec) {
    const sec = Math.max(0, Math.floor(Number(totalSec) || 0));
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${m}:${String(s).padStart(2, '0')}`;
  }

  function renderTimer(state) {
    const el = $('cg-timer');
    if (!el) return;
    const remaining =
      state && state.remainingSec != null
        ? state.remainingSec
        : state && state.durationSec != null
          ? state.durationSec
          : 180;
    el.textContent = formatMmSs(remaining);
    el.classList.toggle('urgent', state && state.status === 'active' && remaining <= 30);
  }

  function renderLeaderboard(board) {
    const list = $('cg-leaderboard');
    const empty = $('cg-leaderboard-empty');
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
        <span class="cg-rank">#${row.rank}</span>
        <span class="cg-word">${escapeHtml(row.displayName || row.user)}${platformBadge(row.platform)}</span>
        <span class="cg-wins">${row.wins} win${row.wins === 1 ? '' : 's'}</span>
      `;
      list.appendChild(li);
    });
  }

  function renderWordGame(state) {
    if (!state) return;
    const statusEl = $('cg-round-status');
    const sub = $('cg-sub');
    const list = $('cg-top-guesses');
    const winner = $('cg-winner');

    const status = state.status || 'idle';
    statusEl.textContent = status === 'revealed' && state.winner ? 'Winner' : status;
    if (status === 'preparing') sub.textContent = 'Preparing semantic rankings…';
    else if (status === 'active') sub.textContent = 'Type a single word in chat to guess.';
    else if (status === 'revealed' && state.winner) sub.textContent = '';
    else if (status === 'revealed' && state.timedOut) sub.textContent = "Time's up — start a new round.";
    else if (status === 'revealed') sub.textContent = '';
    else sub.textContent = 'Waiting for the streamer to start a round…';

    renderTimer(state);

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
      winner.innerHTML = `
        <span class="cg-win-label">Winner</span>
        <span class="cg-win-name">${escapeHtml(state.winner.displayName || state.winner.user)}${platformBadge(
          state.winner.platform,
        )}</span>
        <span class="cg-win-word">${escapeHtml(state.winner.word || '')}</span>
      `;
    } else {
      winner.classList.add('hidden');
      winner.innerHTML = '';
    }

    if (state.leaderboard) renderLeaderboard(state.leaderboard);
  }

  function renderStatus(status) {
    if (!status) return;
    $('cg-brand').textContent = 'Word Guess';
    document.title = 'Word Guess Overlay';
    if (status.wordGame) renderWordGame({ ...status.wordGame, leaderboard: status.leaderboard });
    else if (status.leaderboard) renderLeaderboard(status.leaderboard);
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
          if (data.type === 'chatGamesWordGame') renderWordGame(data.data);
          if (data.type === 'chatGamesLeaderboard') renderLeaderboard(data.data);
        } catch (err) {
          console.error('Word Guess overlay parse error', err);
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
