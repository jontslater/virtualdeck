/* Shared Chat Games overlay renderer. Branding and colors are supplied by the host. */
(function () {
  'use strict';

  const { CHAT_OVERLAY_STYLES, normalizeChatOverlayStyle, CHAT_OVERLAY_COLOR_TOKENS } = window.ChatOverlayStyles;
  const params = new URLSearchParams(location.search);
  const pinned = params.get('style') ? normalizeChatOverlayStyle(params.get('style')) : null;
  const mode = document.body.dataset.mode || 'scene';
  const still = params.get('still') === '1';
  const stage = document.querySelector('.cg-stage');

  const LABELS = { twitch: 'Twitch', tiktok: 'TikTok', youtube: 'YouTube' };
  const NOTE = 'M13 3v11.5a3.3 3.3 0 1 1-3-3.3M13 3c.2 3.2 2.3 5.2 5.5 5.5';
  const note = (c, w) => `<path d="${NOTE}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round"/>`;
  const ICONS = {
    twitch: '<svg viewBox="0 0 24 24"><path fill="currentColor" d="M4 2h18v12l-5 5h-4l-4.5 4H6v-4H2V5.5L4 2z"/><path d="M10 6.5v5M15.5 6.5v5" stroke="var(--badge-bg)" stroke-width="2.6"/></svg>',
    tiktok: `<svg viewBox="0 0 24 24"><g transform="translate(-1.2,-.8)">${note('#25f4ee', 3.1)}</g><g transform="translate(1.4,.9)">${note('#fe2c55', 3.1)}</g>${note('#fff', 2.7)}</svg>`,
    youtube: '<svg viewBox="0 0 24 24"><path fill="currentColor" d="M7.5 4.5v15l12-7.5z"/></svg>',
  };
  const SPARK = '<svg viewBox="0 0 24 24"><path fill="currentColor" d="M12 1.5l2.7 7.8 7.8 2.7-7.8 2.7L12 22.5l-2.7-7.8L1.5 12l7.8-2.7z"/></svg>';
  const TROPHY = '<span class="trophy"><svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M14 7h20v13c0 8-4 12-10 12S14 28 14 20V7z" fill="currentColor" fill-opacity=".18"/><path d="M14 12H6v4c0 7 4 10 10 10M34 12h8v4c0 7-4 10-10 10M24 32v8M15 42h18"/></svg></span>';
  const AVATARS = ['#c4b5fd', '#f9a8d4', '#7dd3fc', '#a7f3d0', '#fde68a', '#fdba74', '#bae6fd', '#d9f99d'];
  const CONFETTI = [[120,572,"#ffcf52",123],[766,435,"#ff4fd8",94],[84,474,"#ffcf52",174],[112,712,"#c2fe13",23],[532,750,"#c2fe13",178],[167,578,"#ff4fd8",171],[134,655,"#42e8ff",49],[1056,727,"#ff4fd8",172],[1003,614,"#c2fe13",7],[109,521,"#ff4fd8",11],[207,748,"#42e8ff",110],[97,614,"#ffcf52",53],[1029,527,"#c2fe13",118],[290,769,"#ffcf52",45],[148,487,"#ffcf52",139],[416,462,"#ff4fd8",125],[1009,502,"#ffcf52",157],[1007,655,"#ff4fd8",54],[149,672,"#c2fe13",142],[1025,601,"#42e8ff",143],[1063,693,"#ff4fd8",110],[860,784,"#c2fe13",4],[144,737,"#ff4fd8",136],[863,757,"#42e8ff",54],[126,473,"#ffcf52",82],[762,773,"#ffcf52",45],[68,468,"#ffcf52",116],[92,758,"#ffcf52",71],[391,765,"#c2fe13",128],[118,597,"#42e8ff",58],[862,455,"#ffcf52",89],[972,652,"#c2fe13",34]];

  const COPY = {
    clean: { title: (n) => (n ? `${n} chat` : 'Combined chat'), sub: 'everyone, one stream', foot: 'Combined chat', kicker: 'First correct answer', win: (w) => `First to guess <b>${w}</b>. Great job!` },
    cards: { title: (n) => (n ? `${n} live chat` : 'Live chat'), sub: 'Twitch, TikTok & YouTube together', kicker: 'We have a winner', win: (w) => `First to guess <b>${w}</b>. Nice one!` },
    glow: { title: (n) => n || 'Chat', win: () => 'First correct answer · Next round coming up' },
    arcade: { title: (n) => (n ? `${n} arcade` : 'Chat arcade'), sub: 'Three platforms · One game', foot: 'Lower rank = closer', kicker: 'VICTORY!', win: (w) => `${w.charAt(0).toUpperCase()}${w.slice(1)} unlocked · GG to every player!` },
    cozy: { title: (n) => (n ? `${n}’s cozy corner` : 'Cozy corner'), sub: 'Pull up a chair, everyone is welcome', foot: 'Combined chat', kicker: 'A little celebration!', win: (w) => `You found <b>${w}</b> first. Wonderful guess!` },
  };

  const state = { style: null, feed: [], game: { status: 'idle', durationSec: 180 }, brand: {}, colors: {}, error: '', winnerKey: null, gameKey: null };
  let els = {};

  const esc = (s) => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const plat = (p) => (LABELS[p] ? p : 'twitch');
  const badge = (p, labeled) => `<span class="badge ${p}${labeled ? ' labeled' : ''}" title="${LABELS[p]}" aria-label="${LABELS[p]}">${ICONS[p]}${labeled ? `<span>${LABELS[p]}</span>` : ''}</span>`;
  const all = (fn) => Object.keys(LABELS).map(fn).join('');
  const mmss = (t) => { const s = Math.max(0, Math.floor(Number(t) || 0)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };

  function avatar(name) {
    let h = 7;
    for (const ch of name) h = (h * 31 + ch.codePointAt(0)) % 9973;
    return `<span class="avatar" style="background:${AVATARS[h % AVATARS.length]}">${esc((Array.from(name)[0] || '?').toUpperCase())}</span>`;
  }

  function money(g) {
    if (g.amount == null || !Number.isFinite(Number(g.amount))) return '';
    try {
      return new Intl.NumberFormat('en-US', { style: 'currency', currency: g.currency || 'USD' }).format(Number(g.amount));
    } catch {
      return `${g.currency} ${Number(g.amount).toFixed(2)}`;
    }
  }

  function chatHtml() {
    const c = COPY[state.style];
    const b = state.brand;
    const logo = b.logo ? `<span class="logo"><img src="${esc(b.logo)}" alt=""></span>` : '';
    const title = esc((b.titles && b.titles[state.style]) || c.title(b.name));
    const err = '<div id="cc-tiktok-error" class="cc-error hidden"></div>';
    const feed = '<div class="feed" id="cc-feed" aria-live="polite"></div>';
    if (state.style === 'glow') {
      return `<section class="chat" id="cc-stage"><header class="header">${logo}<div class="brand"><h2>${title}</h2></div><span class="header-note">Combined live chat</span><div class="legend">${all((p) => badge(p))}</div></header>${err}${feed}</section>`;
    }
    const head = `<header class="header"><div class="brand">${logo}<div><h2>${title}</h2><p>${esc(c.sub)}</p></div></div><span class="live">LIVE</span></header>`;
    const footText = state.style === 'cozy' && b.name ? b.name : c.foot;
    const foot = state.style === 'cards'
      ? `<div class="platform-strip">${all((p) => badge(p, true))}</div>`
      : `<footer class="footer"><div class="legend">${all((p) => `<span class="item">${badge(p)}${LABELS[p]}</span>`)}</div><span>${esc(footText)}</span></footer>`;
    return `<section class="chat" id="cc-stage">${head}${err}${feed}${foot}</section>`;
  }

  function build() {
    const hasChat = mode !== 'game';
    const hasGame = mode !== 'chat';
    stage.classList.toggle('solo', mode !== 'scene');
    stage.classList.toggle('chat-left', state.style === 'cards' || state.style === 'glow');
    stage.innerHTML = (hasChat ? chatHtml() : '') + (hasGame
      ? '<section class="game" id="cg-stage"></section><div class="confetti" hidden></div><section class="winner" id="cg-winner" hidden></section><div class="arcade-note" hidden></div>' +
        (state.style === 'cozy' ? `<span class="deco a" hidden>${SPARK}</span><span class="deco b" hidden>${SPARK}</span>` : '')
      : '');
    const q = (s) => stage.querySelector(s);
    els = { chat: q('.chat'), feed: q('.feed'), err: q('.cc-error'), game: q('.game'), winner: q('.winner'), confetti: q('.confetti'), note: q('.arcade-note') };
    state.winnerKey = null;
    state.gameKey = null;
    layout();
    renderError();
    renderFeed();
    renderGame();
  }

  function layout() {
    const w = innerWidth;
    const h = innerHeight;
    let scale;
    if (mode === 'scene') {
      scale = Math.min(w / 1920, h / 1080);
      stage.style.transform = `translate(${(w - 1920 * scale) / 2}px,${(h - 1080 * scale) / 2}px) scale(${scale})`;
      return;
    }
    const design = mode === 'chat' ? 640 : 960;
    scale = Math.min(1, w / design);
    if (mode === 'game') scale = Math.min(scale, Math.max(0.3, h / 640));
    stage.style.width = `${w / scale}px`;
    stage.style.height = `${h / scale}px`;
    stage.style.transform = `scale(${scale})`;
  }

  function renderError() {
    if (!els.err) return;
    els.err.textContent = state.error;
    els.err.classList.toggle('hidden', !state.error);
  }

  function renderFeed() {
    if (!els.feed) return;
    const max = mode === 'scene' ? 8 : 30;
    els.feed.innerHTML = state.feed.slice(-max).map((m) => {
      const p = plat(m.platform);
      const name = String(m.displayName || m.user || '?');
      const who = (tag) => `<${tag} class="who">${badge(p)}<b class="user">${esc(name)}</b></${tag}>`;
      const g = m.gift;
      if (g && (g.type === 'superchat' || g.type === 'supersticker')) {
        const text = m._masked ? '★★★' : (m.message === `[${g.type}]` ? '' : m.message);
        return `<div class="msg super ${p}">${avatar(name)}<div class="body"><div class="super-head">${who('div')}<span class="amount"><span class="super-label">${g.type === 'superchat' ? 'SUPER CHAT' : 'SUPER STICKER'}</span> ${esc(money(g))}</span></div>${text ? `<div class="text">${esc(text)}</div>` : ''}</div></div>`;
      }
      const guess = m.guess;
      const win = Boolean(guess && guess.won);
      const rank = guess && state.style === 'arcade' ? `<span class="rank">#${esc(guess.rank)}</span>` : '';
      return `<div class="msg ${p}${win ? ' win' : ''}${rank ? '' : ' plain'}">${avatar(name)}<div class="body">${who('span')}<span class="text">${esc(m._masked ? '★★★' : m.message)}</span>${rank}${win ? '<span class="correct">✦ correct</span>' : ''}</div></div>`;
    }).join('');
    // Drop the oldest rows until the newest fit without clipping.
    while (els.feed.children.length > 1 && els.feed.scrollHeight > els.feed.clientHeight + 1) els.feed.firstElementChild.remove();
  }

  function tilesHtml(g) {
    let chars;
    if (g.status === 'revealed' && g.secretRevealed) chars = Array.from(String(g.secretRevealed).toUpperCase());
    // Fixed count while hidden so the tiles never reveal the word length.
    else if (g.status === 'active') chars = Array(8).fill('?');
    else return '';
    const cls = chars.length > 16 ? ' xlong' : chars.length > 11 ? ' long' : '';
    return `<div class="lettertiles${cls}">${chars.map((c) => `<span>${esc(c)}</span>`).join('')}</div>`;
  }

  function ranksHtml(list) {
    return `<ol class="ranks" id="cg-top-guesses">${list.map((x) => `<li><span class="r">#${esc(x.rank)}</span><span class="w">${esc(x.word)}</span><span class="g"><span>${esc(x.displayName || x.user)}</span>${badge(plat(x.platform))}</span></li>`).join('')}</ol>`;
  }

  function normalizeMini(g) {
    if (!g) return g;
    const o = g.overlay || {};
    const statusMap = { warning: 'preparing', collecting: 'active', 'vee-turn': 'active', closed: 'revealed' };
    return Object.assign({}, g, {
      id: g.roundId || g.id,
      label: g.label,
      status: statusMap[g.status] || g.status,
      remainingSec: g.remainingMs != null ? Math.ceil(g.remainingMs / 1000) : null,
      secretRevealed: g.hideAnswers ? null : g.answer,
      topGuesses: [],
      winner: g.results && g.results.awarded && g.results.awarded[0]
        ? { displayName: g.results.awarded[0].displayName, platform: g.results.awarded[0].platform, word: g.answer }
        : null,
      overlay: o,
      teaser: g.teaser || [],
      correctCount: g.correctCount,
      prompt: g.prompt || g.publicPrompt,
      hideAnswers: g.hideAnswers,
      kind: o.kind || g.id,
    });
  }

  function multiGameHtml(g) {
    const o = g.overlay || {};
    const kind = o.kind || g.kind || '';
    const left = g.remainingSec != null ? g.remainingSec : (g.remainingMs != null ? Math.ceil(g.remainingMs / 1000) : null);
    const timer = left != null ? `<span class="cg-timer" id="cg-timer">${mmss(left)}</span>` : '';
    const teasers = (g.teaser || []).map((t) => `<div class="cg-teaser">${esc(t)}</div>`).join('');
    const count = g.correctCount != null ? `<div class="cg-count">${esc(g.correctCount)} correct</div>` : '';
    const title = (name) => `<div class="game-top"><span>${name}</span>${timer}<span class="game-status">${esc(g.status || '')}</span></div>`;
    if (kind === 'unscramble') {
      return `${title('Unscramble')}<div class="game-main"><p class="jumble" style="font-size:42px;letter-spacing:0.2em;font-weight:800;">${esc(o.jumble || g.prompt || '')}</p><p>${esc(g.hint || 'Unscramble the letters in chat')}</p>${count}${teasers}</div>`;
    }
    if (kind === 'emoji-riddles') {
      return `${title('Emoji Riddles')}<div class="game-main"><p style="font-size:64px;line-height:1.2;">${esc(o.emojis || g.prompt || '')}</p><p>Guess the phrase in chat</p>${count}${teasers}</div>`;
    }
    if (kind === 'finish-sentence') {
      return `${title('Finish the Sentence')}<div class="game-main"><p style="font-size:28px;">${esc(o.prompt || g.prompt || '')}</p>${count}${teasers}</div>`;
    }
    if (kind === 'save-the-candle') {
      const flames = '🔥'.repeat(Math.max(0, Number(o.candle) || 0));
      return `${title('Save the Candle')}<div class="game-main"><p class="lettertiles" style="font-size:36px;letter-spacing:0.15em;">${esc(o.pattern || '')}</p><p>Vote letters · candle ${esc(o.candle)}/${esc(o.maxCandle)} ${flames || '💨'}</p></div>`;
    }
    if (kind === 'this-or-that') {
      return `${title('This or That')}<div class="game-main"><p style="font-size:32px;"><b>1)</b> ${esc(o.a)} &nbsp;|&nbsp; <b>2)</b> ${esc(o.b)}</p><p>${esc((o.totals && o.totals.a) || 0)} vs ${esc((o.totals && o.totals.b) || 0)}</p></div>`;
    }
    if (kind === 'five-letter') {
      const rows = (o.rows || []).map((r) => `<div class="wd-row">${r.tiles.map((t, i) => `<span class="wd-${t}">${esc(String(r.word)[i].toUpperCase())}</span>`).join('')}</div>`).join('');
      return `${title('Five-Letter Board')}<div class="game-main">${rows || '<p>Waiting for guesses…</p>'}</div>`;
    }
    if (kind === 'trivia') {
      const choices = (o.choices || []).map((c, i) => `<div><b>${i + 1}.</b> ${esc(c)}</div>`).join('');
      return `${title('Cozy Trivia')}<div class="game-main"><p style="font-size:26px;">${esc(o.question || g.prompt || '')}</p>${choices}${count}${teasers}</div>`;
    }
    if (kind === 'chat-favorites') {
      const board = (o.board || []).map((b) => `<div>#${esc(b.rank)} ${b.revealed && b.answer ? esc(b.answer) : '•••'} <span>(${esc(b.count || 0)})</span></div>`).join('');
      return `${title('Chat Favorites')}<div class="game-main"><p>${esc(o.prompt || '')}</p><p>${esc(o.submissionCount || 0)} answers</p>${board}</div>`;
    }
    if (kind === 'word-chain') {
      return `${title('Word Chain')}<div class="game-main"><p>Next letter: <b>${esc((o.nextLetter || '?').toUpperCase())}</b></p><p style="font-size:24px;">${esc((o.chain || []).join(' → '))}</p></div>`;
    }
    if (kind === 'call-it') {
      const outs = (o.outcomes || []).map((x, i) => `<div><b>${i + 1}.</b> ${esc(x)} — ${esc((o.totals && o.totals[i]) || 0)}</div>`).join('');
      return `${title('Call It!')}${o.locked ? '<span>LOCKED</span>' : ''}<div class="game-main"><p>${esc(o.prompt || '')}</p>${outs}</div>`;
    }
    return null;
  }

  function gameHtml(g, ranks) {
    const s = g.status || 'idle';
    const round = g.id && s !== 'idle' ? `Round ${String(g.id).padStart(2, '0')}` : '';
    const active = s === 'active';
    const won = s === 'revealed' && g.winner;
    const done = s === 'revealed';
    const timer = active || mode === 'game' ? `<span class="cg-timer" id="cg-timer"></span>` : '';
    const idle = g.error ? esc(g.error) : s === 'preparing' ? 'Preparing the next word…' : 'Waiting for the next round…';
    const over = g.timedOut ? 'Time’s up! Here was the hidden word.' : 'Here was the hidden word.';
    const say = (a, w) => (active ? a : won ? w : done ? over : idle);
    const st = (a, w, d) => (active ? a : won ? w : done ? (g.timedOut ? 'Time’s up' : d) : s === 'preparing' ? 'Get ready' : 'Standby');
    const t = tilesHtml(g);
    const join = (...p) => p.filter(Boolean).join(' · ');
    switch (state.style) {
      case 'cards':
        return `<div class="game-top"><h2>Word Guess ${round ? `<span class="round-sub">/ ${round}</span>` : ''}</h2>${timer}<span class="pill">${st('Live', '✓ Solved', 'Revealed')}</span></div><p>${say('Type a single word in chat to guess. The first correct answer wins.', 'Type a single word in chat to guess. The first correct answer wins.')}</p>${t}${ranks}`;
      case 'glow':
        return `<div class="kicker">${join('Word Guess', round, st('Live', 'Solved', 'Revealed'))}</div>${timer}${t}<p>${say('Any single word in chat counts as a guess', 'Any single word in chat counts as a guess')}</p>${ranks}`;
      case 'arcade':
        return `<div class="game-top"><h2>WORD GUESS</h2>${timer}<div class="round">${join('Word Guess', round)}<b>${st('In play', 'Level cleared', 'Revealed')}</b></div></div><div class="game-main">${t}<div class="game-bottom"${t ? '' : ' style="margin-top:0"'}><span>${say('Type any single word to make a guess', 'Type any single word to make a guess')}</span><b>1st correct answer wins</b></div></div>${ranks}`;
      case 'cozy':
        return `<div class="game-top"><h2><span class="star">${SPARK}</span>Word Guess</h2>${timer}<span class="round">${join(round, st('Playing', 'Solved!', 'Revealed'))}</span></div><p>${say('Just type a word in chat. Every guess is welcome!', 'Just type a word in chat. Every guess is welcome!')}</p>${t}${ranks}`;
      default:
        return `<div class="game-top"><span>${join('Word Guess', round)}</span>${timer}<span class="game-status">${st('Live', 'Round complete', 'Revealed')}</span></div><div class="game-main"><p${t ? '' : ' style="margin-bottom:0"'}>${say('Type a single word in chat to guess the hidden word.', 'The hidden word was solved. Next round starts soon!')}</p>${t}</div>${ranks}`;
    }
  }

  function renderWinner(g) {
    const w = g.status === 'revealed' ? g.winner : null;
    const key = w ? `${g.id}:${w.word}:${w.user}` : '';
    if (key === state.winnerKey) return;
    state.winnerKey = key;
    els.winner.hidden = !w;
    stage.querySelectorAll('.deco').forEach((d) => { d.hidden = !w; });
    els.confetti.hidden = !(w && state.style === 'arcade');
    if (!w) { els.winner.innerHTML = ''; return; }
    const c = COPY[state.style];
    const label = `Winner: ${w.displayName || w.user} (${LABELS[plat(w.platform)]})`;
    const h1 = `<h1>${esc(label)}</h1>`;
    const p = `<p>${c.win(esc(w.word))}</p>`;
    els.winner.innerHTML = state.style === 'glow' ? `${TROPHY}${h1}${p}` : `<div class="trophy-wrap">${TROPHY}</div><div><div class="kicker">${c.kicker}</div>${h1}${p}</div>`;
    if (!els.confetti.hidden) {
      els.confetti.classList.toggle('live', !still);
      els.confetti.innerHTML = CONFETTI.map(([x, y, col, r], i) => {
        const pos = mode === 'scene' ? `left:${x}px;top:${y}px` : `left:${(x / 1150) * 100}%;top:${((y - 400) / 420) * 100}%`;
        return `<i style="${pos};--c:${col};--d:${(i % 8) * 60}ms;--x:${((i % 7) - 3) * 30}px;transform:rotate(${r}deg)"></i>`;
      }).join('');
    }
  }

  function fitWinner() {
    const h1 = els.winner.querySelector('h1');
    if (!h1) return;
    h1.style.fontSize = '';
    h1.classList.remove('wrap');
    let size = parseFloat(getComputedStyle(h1).fontSize);
    while (h1.scrollWidth > h1.clientWidth + 1 && size > 28) { size -= 2; h1.style.fontSize = `${size}px`; }
    if (h1.scrollWidth > h1.clientWidth + 1) h1.classList.add('wrap');
  }

  function renderGame() {
    if (!els.game) return;
    const g = state.game;
    const s = g.status || 'idle';
    const top = s === 'idle' || s === 'preparing' ? [] : g.topGuesses || [];
    const key = JSON.stringify([s, g.id, g.secretRevealed, g.timedOut, g.error, g.guessCount, Boolean(g.winner), top.length]);
    if (key !== state.gameKey) {
      state.gameKey = key;
      renderWinner(g);
      fitWinner();
      els.winner.style.top = '';
      const arcadeScene = state.style === 'arcade' && mode === 'scene';
      let list = top;
      if (arcadeScene) list = [];
      else if (mode === 'scene') list = s === 'active' ? top.slice(0, 6) : [];
      els.note.hidden = true;
      if (arcadeScene) {
        const near = top.filter((x) => x.rank !== 1).slice(0, 3);
        els.note.hidden = !near.length;
        els.note.innerHTML = `<div>CLOSEST GUESSES</div>${near.map((x) => `<div>${esc(x.word)} <b>#${esc(x.rank)}</b></div>`).join('')}`;
      }
      const paint = () => { const multi = multiGameHtml(g); els.game.innerHTML = multi || gameHtml(g, list.length ? ranksHtml(list) : ''); };
      paint();
      if (mode === 'scene') {
        if (arcadeScene) els.note.style.top = els.winner.hidden ? `${els.game.offsetTop + els.game.offsetHeight + 36}px` : '';
        if (!els.winner.hidden) {
          const min = els.game.offsetTop + els.game.offsetHeight + 40;
          if (els.winner.offsetTop < min) els.winner.style.top = `${min}px`;
        }
        while (list.length && els.game.offsetTop + els.game.offsetHeight > 1040) { list = list.slice(0, -1); paint(); }
      } else {
        while (list.length && els.game.offsetHeight + (els.winner.hidden ? 0 : els.winner.offsetHeight + 36) + 60 > stage.clientHeight) { list = list.slice(0, -1); paint(); }
      }
    }
    const timer = els.game.querySelector('#cg-timer');
    if (timer) {
      const left = g.remainingSec != null ? g.remainingSec : g.durationSec != null ? g.durationSec : 180;
      timer.textContent = mmss(left);
      timer.classList.toggle('urgent', s === 'active' && left <= 30);
    }
  }

  function applyColors() {
    for (const k of CHAT_OVERLAY_COLOR_TOKENS) {
      const raw = params.get(k) || state.colors[k] || '';
      const hex = String(raw).replace(/^#/, '');
      if (/^[0-9a-f]{6}$/i.test(hex)) document.documentElement.style.setProperty(`--cg-${k}`, `#${hex}`);
      else document.documentElement.style.removeProperty(`--cg-${k}`);
    }
  }

  function setStyle(id, force) {
    const next = normalizeChatOverlayStyle(id);
    document.body.dataset.style = next;
    if (mode === 'board') return;
    if (next === state.style && !force) return;
    state.style = next;
    const ready = () => {
      if (state.style !== next) return;
      build();
      document.body.classList.add('cg-ready');
      document.fonts.ready.then(() => { state.gameKey = null; renderFeed(); renderGame(); });
    };
    const sheet = document.getElementById('cg-style-sheet');
    const href = `/chat-games-styles/${next}.css`;
    if (sheet.getAttribute('href') === href) {
      if (sheet.sheet && !sheet.dataset.loading) ready();
      else sheet.addEventListener('load', ready, { once: true });
      return;
    }
    // Swap in a fresh <link>; changing href in place does not reliably fire load.
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.id = 'cg-style-sheet';
    link.dataset.loading = '1';
    link.addEventListener('load', () => { delete link.dataset.loading; ready(); }, { once: true });
    link.setAttribute('href', href);
    sheet.replaceWith(link);
  }

  function onStatus(st) {
    if (!st) return;
    if (st.activeGameId && st.activeGameId !== 'word-guess' && st.games && st.games.active) {
      state.game = normalizeMini(st.games.active);
    } else if (st.wordGame) {
      state.game = st.wordGame;
    }
    const tt = st.tiktok || {};
    state.error = tt.status === 'error' || (tt.status === 'reconnecting' && tt.error) ? tt.error || 'TikTok connection error' : '';
    if (st.overlayColors) { state.colors = st.overlayColors; applyColors(); }
    let force = false;
    if (st.overlayBrand && JSON.stringify(st.overlayBrand) !== JSON.stringify(state.brand)) { state.brand = st.overlayBrand; force = true; }
    const next = pinned || normalizeChatOverlayStyle(st.overlayStyle || state.style);
    if (mode === 'board') { setStyle(next); return; }
    if (next !== state.style || force) setStyle(next, force);
    else if (els.chat || els.game) { renderError(); renderGame(); }
  }

  function connect() {
    const ws = new WebSocket(`${location.protocol === 'https:' ? 'wss:' : 'ws:'}//${location.host}/?overlay=chat-games`);
    ws.onmessage = (e) => {
      try {
        const d = JSON.parse(e.data);
        if (d.type === 'chatGamesStatus') onStatus(d.data);
        else if (d.type === 'chatGamesChat') { state.feed = (d.data && d.data.feed) || []; renderFeed(); }
        else if (d.type === 'chatGamesWordGame' && d.data) { state.game = d.data; renderGame(); }
      } catch (err) { console.error('Chat Games overlay parse error', err); }
    };
    ws.onclose = () => setTimeout(connect, 2500);
  }

  applyColors();
  setStyle(pinned || 'clean');
  if (mode !== 'board') {
    addEventListener('resize', () => { layout(); state.gameKey = null; renderFeed(); renderGame(); });
  }
  connect();
  window.vdChatGamesOverlay = { styles: CHAT_OVERLAY_STYLES, get style() { return document.body.dataset.style; } };
})();
