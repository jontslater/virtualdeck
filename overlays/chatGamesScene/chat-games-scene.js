/* global window, document, WebSocket, CHAT_OVERLAY_STYLES, normalizeChatOverlayStyle, DEFAULT_CHAT_OVERLAY_STYLE */
(function () {
  'use strict';

  const params = new URLSearchParams(location.search);
  const style = normalizeChatOverlayStyle(params.get('style') || DEFAULT_CHAT_OVERLAY_STYLE);
  document.body.dataset.style = style;
  const sheet = document.getElementById('cg-style-sheet');
  if (sheet) sheet.href = `/chat-games-styles/${style}.css`;

  const demo = params.get('demo') === '1';
  let reconnectTimer = null;

  function $(id) {
    return document.getElementById(id);
  }

  function escapeHtml(s) {
    return String(s || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function platformClass(platform) {
    if (platform === 'tiktok') return 'tiktok';
    if (platform === 'youtube') return 'youtube';
    return 'twitch';
  }

  function avatarColor(name) {
    const palette = ['#c4b5fd', '#f9a8d4', '#7dd3fc', '#a7f3d0', '#fde68a', '#fdba74', '#bae6fd', '#d9f99d'];
    let h = 0;
    const s = String(name || 'u');
    for (let i = 0; i < s.length; i += 1) h = (h + s.charCodeAt(i) * (i + 1)) % palette.length;
    return palette[h];
  }

  function formatAmount(gift) {
    if (!gift) return '';
    if (gift.amount != null && gift.currency) return `${gift.currency} ${Number(gift.amount).toFixed(2)}`;
    if (gift.amount != null) return `$${Number(gift.amount).toFixed(2)}`;
    return String(gift.type || 'gift').toUpperCase();
  }

  function renderFeed(messages) {
    const feed = $('cg-feed');
    if (!feed) return;
    feed.innerHTML = '';
    (messages || []).slice(-10).forEach((m) => {
      const p = platformClass(m.platform);
      const superChat = m.gift && (m.gift.type === 'superchat' || m.gift.type === 'supersticker');
      const win = Boolean(m._correct);
      const row = document.createElement('div');
      row.className = `msg ${p}${superChat ? ' super' : ''}${win ? ' win' : ''}`;
      const initial = String(m.displayName || m.user || '?').slice(0, 1).toUpperCase();
      if (superChat) {
        row.innerHTML = `
          <span class="avatar" style="background:${avatarColor(m.displayName)}">${escapeHtml(initial)}</span>
          <div class="body">
            <div class="super-head">
              <div class="who"><span class="badge ${p}"></span><b class="user">${escapeHtml(m.displayName || m.user)}</b></div>
              <span class="amount"><span class="super-label">SUPER CHAT</span> ${escapeHtml(formatAmount(m.gift))}</span>
            </div>
            <div class="text">${escapeHtml(m.message)}</div>
          </div>`;
      } else {
        row.innerHTML = `
          <span class="avatar" style="background:${avatarColor(m.displayName)}">${escapeHtml(initial)}</span>
          <div class="body">
            <span class="who"><span class="badge ${p}"></span><b class="user">${escapeHtml(m.displayName || m.user)}</b></span>
            <span class="text">${escapeHtml(m.message)}</span>
            ${win ? '<span class="correct">✦ correct</span>' : ''}
          </div>`;
      }
      feed.appendChild(row);
    });
  }

  function renderWordGame(state) {
    if (!state) return;
    const status = state.status || 'idle';
    $('cg-round-status').textContent =
      status === 'revealed' && state.winner
        ? 'ROUND COMPLETE'
        : status === 'active'
          ? `LIVE · ${state.remainingSec || 0}s`
          : status === 'preparing'
            ? 'PREPARING'
            : 'Idle';
    $('cg-round-label').textContent = `Word Guess${state.id ? ` · Round ${String(state.id).padStart(2, '0')}` : ''}`;

    const tiles = $('cg-lettertiles');
    const ranks = $('cg-ranks');
    const winner = $('cg-winner');
    if (status === 'revealed' && state.secretRevealed) {
      $('cg-round-copy').textContent = 'The hidden word was solved. Next round starts soon!';
      tiles.hidden = false;
      tiles.innerHTML = String(state.secretRevealed)
        .toUpperCase()
        .split('')
        .map((ch) => `<span>${escapeHtml(ch)}</span>`)
        .join('');
    } else if (status === 'active') {
      $('cg-round-copy').textContent = 'Guess the secret word with a single chat message.';
      tiles.hidden = true;
      tiles.innerHTML = '';
    } else {
      $('cg-round-copy').textContent = 'Waiting for the streamer to start a round…';
      tiles.hidden = true;
    }

    if (ranks) {
      ranks.innerHTML = '';
      (state.topGuesses || []).slice(0, 6).forEach((g, i) => {
        const li = document.createElement('li');
        li.innerHTML = `<b>#${i + 1}</b> ${escapeHtml(g.word)} <span>${escapeHtml(g.displayName || g.user)} (${escapeHtml(
          g.platform,
        )})</span>`;
        ranks.appendChild(li);
      });
    }

    if (state.winner) {
      winner.hidden = false;
      $('cg-winner-title').textContent =
        state.winner.label || `Winner: ${state.winner.displayName || state.winner.user} (${state.winner.platform})`;
      $('cg-winner-detail').innerHTML = `First to guess <b>${escapeHtml(state.winner.word)}</b>. Great job!`;
    } else {
      winner.hidden = true;
    }
  }

  function demoPayload() {
    const feed = [
      { platform: 'twitch', user: 'MoonlitMomo', displayName: 'MoonlitMomo', message: 'Hey Vee! Ready to play?' },
      { platform: 'tiktok', user: 'PebblePop', displayName: 'PebblePop', message: 'ocean' },
      {
        platform: 'youtube',
        user: 'SunnySideSam',
        displayName: 'SunnySideSam',
        message: "Love these word games! Here's a snack, Vee.",
        gift: { type: 'superchat', amount: 5, currency: 'USD' },
      },
      { platform: 'twitch', user: 'CloverByte', displayName: 'CloverByte', message: 'tide' },
      { platform: 'tiktok', user: 'NeonNoodle', displayName: 'NeonNoodle', message: 'waves' },
      { platform: 'youtube', user: 'MapleMuffin', displayName: 'MapleMuffin', message: 'harbor' },
      { platform: 'youtube', user: 'YTFan', displayName: 'YTFan', message: 'lighthouse', _correct: true },
      { platform: 'twitch', user: 'PixelPine', displayName: 'PixelPine', message: 'gg! I was so close to getting it' },
    ];
    renderFeed(feed);
    renderWordGame({
      id: 4,
      status: 'revealed',
      secretRevealed: 'lighthouse',
      winner: { displayName: 'YTFan', platform: 'youtube', word: 'lighthouse', label: 'Winner: YTFan (YouTube)' },
      topGuesses: [
        { word: 'lighthouse', displayName: 'YTFan', platform: 'youtube', rank: 1 },
        { word: 'harbor', displayName: 'MapleMuffin', platform: 'youtube', rank: 12 },
        { word: 'waves', displayName: 'NeonNoodle', platform: 'tiktok', rank: 40 },
      ],
    });
  }

  function connect() {
    if (demo) {
      demoPayload();
      return;
    }
    try {
      const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
      const ws = new WebSocket(`${proto}//${location.host}`);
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
          if (data.type === 'chatGamesChat') renderFeed(data.data && data.data.feed);
          if (data.type === 'chatGamesWordGame') renderWordGame(data.data);
          if (data.type === 'chatGamesStatus' && data.data && data.data.wordGame) renderWordGame(data.data.wordGame);
        } catch (err) {
          console.error('Chat Games scene parse error', err);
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
  window.vdChatGamesScene = { style, styles: CHAT_OVERLAY_STYLES };
})();
