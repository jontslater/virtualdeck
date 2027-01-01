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

  function $(id) {
    return document.getElementById(id);
  }

  function wsUrl() {
    const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
    return `${proto}//${location.host}`;
  }

  function platformBadge(platform) {
    const p =
      platform === 'tiktok' ? 'tiktok' : platform === 'youtube' ? 'youtube' : 'twitch';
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

  function renderWordGame(state) {
    if (!state) return;
    const statusEl = $('cg-round-status');
    const sub = $('cg-sub');
    const list = $('cg-top-guesses');
    const winner = $('cg-winner');
    const tiles = $('cg-lettertiles');

    const status = state.status || 'idle';
    statusEl.textContent =
      status === 'revealed' && state.winner
        ? 'ROUND COMPLETE'
        : status === 'active'
          ? 'LIVE'
          : status;
    if (status === 'preparing') sub.textContent = 'Preparing semantic rankings…';
    else if (status === 'active') sub.textContent = 'Type a single word in chat to guess.';
    else if (status === 'revealed' && state.winner) sub.textContent = 'The hidden word was solved. Next round starts soon!';
    else if (status === 'revealed' && state.timedOut) sub.textContent = "Time's up — start a new round.";
    else if (status === 'revealed') sub.textContent = '';
    else sub.textContent = 'Waiting for the streamer to start a round…';

    renderTimer(state);

    if (tiles) {
      if (status === 'revealed' && state.secretRevealed) {
        tiles.hidden = false;
        tiles.innerHTML = String(state.secretRevealed)
          .toUpperCase()
          .split('')
          .map((ch) => `<span>${escapeHtml(ch)}</span>`)
          .join('');
      } else {
        tiles.hidden = true;
        tiles.innerHTML = '';
      }
    }

    list.innerHTML = '';
    (state.topGuesses || []).forEach((g, i) => {
      const li = document.createElement('li');
      li.innerHTML = `<b>#${g.rank != null ? g.rank : i + 1}</b> ${escapeHtml(g.word)} <span>${escapeHtml(
        g.displayName || g.user,
      )} (${escapeHtml(g.platform)})</span>`;
      list.appendChild(li);
    });

    if (state.winner) {
      winner.hidden = false;
      winner.classList.remove('hidden');
      const label =
        state.winner.label ||
        `Winner: ${state.winner.displayName || state.winner.user} (${state.winner.platform})`;
      winner.innerHTML = `
        <div class="trophy-wrap"><span class="trophy">★</span></div>
        <div>
          <div class="kicker">First correct answer</div>
          <h1>${escapeHtml(label)}</h1>
          <p>First to guess <b>${escapeHtml(state.winner.word || '')}</b>. Great job!</p>
        </div>
      `;
    } else {
      winner.hidden = true;
      winner.classList.add('hidden');
      winner.innerHTML = '';
    }
  }

  function renderStatus(status) {
    if (!status) return;
    $('cg-brand').textContent = 'Word Guess';
    document.title = 'Word Guess Overlay';
    if (status.wordGame) renderWordGame(status.wordGame);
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
