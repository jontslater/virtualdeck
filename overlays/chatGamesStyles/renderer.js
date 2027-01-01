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
    const footText = state.style === 'cozy' && b.name ? b.name : state.style === 'arcade' && state.mini ? 'Combined chat' : c.foot;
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
        const text = m.message === `[${g.type}]` ? '' : m.message;
        return `<div class="msg super ${p}">${avatar(name)}<div class="body"><div class="super-head">${who('div')}<span class="amount"><span class="super-label">${g.type === 'superchat' ? 'SUPER CHAT' : 'SUPER STICKER'}</span> ${esc(money(g))}</span></div>${text ? `<div class="text">${esc(text)}</div>` : ''}</div></div>`;
      }
      const guess = m.guess;
      const win = Boolean(guess && guess.won);
      const rank = guess && state.style === 'arcade' ? `<span class="rank">#${esc(guess.rank)}</span>` : '';
      return `<div class="msg ${p}${win ? ' win' : ''}${rank ? '' : ' plain'}">${avatar(name)}<div class="body">${who('span')}<span class="text">${esc(m.message)}</span>${rank}${win ? '<span class="correct">✦ correct</span>' : ''}</div></div>`;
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

  // ---- Other Chat Games -------------------------------------------------
  const host = () => esc(state.brand.host || state.brand.name || 'Host');
  const tiles = (chars) => `<div class="lettertiles${chars.length > 16 ? ' xlong' : chars.length > 11 ? ' long' : ''}">${chars.map((c) => `<span>${esc(c || ' ')}</span>`).join('')}</div>`;
  const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
  const prompt = (t) => `<div class="mg-prompt">${esc(t)}</div>`;
  const answer = (t) => (t ? `<div class="mg-answer">${esc(t)}</div>` : '');
  const chips = (list) => (list.length ? `<div class="mg-chips">${list.map((c) => `<span class="mg-chip">${c}</span>`).join('')}</div>` : '');
  const bar = (pct, color) => `<span class="mg-bar"><i style="width:${Math.max(0, Math.min(100, pct))}%${color ? `;background:${color}` : ''}"></i></span>`;
  const sum = (a) => a.reduce((x, y) => x + y, 0);
  const pct = (n, t) => (t ? Math.round((n / t) * 100) : 0);

  function choices(list, totals, correct, done) {
    const t = totals ? sum(totals) : 0;
    return `<div class="mg-choices${list.length === 4 ? ' grid' : ''}">${list.map((c, i) => {
      const cls = done && correct != null ? (i === correct ? ' right' : ' dim') : '';
      const share = totals ? pct(totals[i], t) : 0;
      return `<div class="mg-choice${cls}">${totals ? `<i style="width:${share}%"></i>` : ''}<b>${i + 1}</b><span>${esc(c)}</span>${totals ? `<em>${totals[i]}</em>` : ''}</div>`;
    }).join('')}</div>`;
  }

  function split(a, b) {
    const t = a + b;
    const l = t ? pct(a, t) : 50;
    return `<span class="mg-split"><i style="width:${l}%"></i><i style="width:${100 - l}%"></i></span>`;
  }

  function miniBody(g) {
    const o = g.overlay || {};
    const done = g.status === 'revealed';
    const hold = g.status === 'hold';
    switch (g.id) {
      case 'unscramble': {
        const hints = [o.category && `Category: <b>${esc(o.category)}</b>`, o.firstLetter && `Starts with <b>${esc(o.firstLetter)}</b>`].filter(Boolean);
        return { how: done ? 'Here was the word!' : 'Type the unscrambled word in chat.', html: tiles(Array.from(done ? String(g.answer).toUpperCase() : o.jumble)) + (done ? '' : chips(hints)) };
      }
      case 'emoji-riddles':
        return { how: done ? 'Here was the answer!' : `What do these emojis mean? (${plural(o.words, 'word')})`, html: `<div class="mg-emoji">${esc(o.emojis)}</div>${answer(g.answer)}` };
      case 'finish-sentence': {
        const favs = (o.favorites || []).map((f) => `<div class="mg-fav">${badge(plat(f.platform))}<span>${esc(f.text)}</span><em>${esc(f.name)}</em></div>`).join('');
        if (o.free) return { how: hold ? `${host()} is picking favorites…` : done ? 'Today’s favorites' : 'No wrong answers! Finish the sentence in chat.', html: prompt(o.prompt) + (favs ? `<div class="mg-list">${favs}</div>` : '') };
        return { how: done ? 'Here was the answer!' : 'Fill in the blank in chat.', html: prompt(o.prompt) + answer(g.answer) };
      }
      case 'trivia':
        return { how: done ? 'Here is how chat answered.' : 'Send 1–4 or the answer. One guess each.', html: prompt(o.question) + choices(o.choices, o.totals, o.correct, done) };
      case 'this-or-that': {
        const [a, b] = o.totals;
        const t = a + b;
        const rows = Object.entries(o.byPlatform).map(([p, [x, y]]) => `<div class="mg-row">${badge(plat(p))}<b>${x}</b>${split(x, y)}<b>${y}</b></div>`).join('');
        return { how: done ? 'The votes are in!' : 'Send 1 or 2, or type your pick.', html: `<div class="mg-versus"><div><b>1</b>${esc(o.choices[0])}<em>${pct(a, t)}%</em></div><span>or</span><div><b>2</b>${esc(o.choices[1])}<em>${t ? 100 - pct(a, t) : 0}%</em></div></div>${split(a, b)}${rows ? `<div class="mg-list">${rows}</div>` : ''}` };
      }
      case 'call-it':
        return { how: hold ? `Predictions locked. Waiting for ${host()}…` : done ? 'The result is in!' : 'Call it! Send your pick. Free points only.', html: prompt(o.prompt) + choices(o.choices, o.totals, o.correct, done) };
      case 'chat-favorites': {
        const board = o.board.map((s) => `<div class="mg-choice${s.hit ? ' right' : ''}"><b>${s.rank}</b><span>${s.answer ? esc(s.answer) : '? ? ?'}</span>${s.count != null ? `<em>${s.count}</em>` : ''}</div>`).join('');
        return {
          how: done ? `${host()} found ${o.hits} of ${o.board.length}.` : hold ? `${host()} is guessing what chat said!` : 'Send one answer. Answers stay hidden.',
          html: prompt(o.prompt) + (board ? `<div class="mg-choices grid">${board}</div>` : `<div class="mg-big">${plural(g.participants, 'answer')} in</div>`) + chips((o.misses || []).map((m) => `✗ ${esc(m)}`)),
        };
      }
      case 'save-the-candle': {
        const h = Math.round((o.candle / o.max) * 100);
        const candle = `<div class="mg-candle" aria-label="${o.candle} of ${o.max} left"><span class="flame${o.candle ? '' : ' out'}"></span><span class="wax" style="height:${12 + h * 0.9}px"></span></div>`;
        const info = [o.category && `Category: <b>${esc(o.category)}</b>`, `<b>${o.candle}</b>/${o.max} candle left`, o.wrong.length && `Missed: ${o.wrong.join(' ')}`].filter(Boolean);
        return {
          how: done ? (o.won ? 'Chat saved the candle!' : 'The candle went out. Good try!') : o.solving ? 'Someone solved it! Last chance to send your solve…' : 'Send one letter to vote, or the whole word to solve.',
          html: `<div class="mg-side">${candle}<div>${tiles(o.pattern)}${chips(info)}${done ? '' : chips(o.votes.map((v) => `${esc(v.letter)} × ${v.n}`))}</div></div>`,
        };
      }
      case 'five-letter': {
        const rows = Array.from({ length: o.maxRows }, (_, i) => {
          const r = o.rows[i];
          return `<div class="mg-wrow">${Array.from({ length: 5 }, (__, j) => `<span class="${r ? `t-${r.tiles[j]}` : ''}">${r ? esc(r.word[j].toUpperCase()) : ''}</span>`).join('')}</div>`;
        }).join('');
        return { how: done ? (o.won ? 'Chat cracked it!' : 'Out of rows. Here was the word.') : 'Send any five-letter word. Chat’s top pick goes on the board.', html: `<div class="mg-board">${rows}</div>${done && !o.won ? answer(String(g.answer).toUpperCase()) : ''}` };
      }
      case 'word-chain': {
        const links = o.chain.map((c) => `<span class="mg-chip">${c.platform ? badge(plat(c.platform)) : ''}${esc(c.word)}</span>`).join('<span class="mg-arrow">→</span>');
        const cat = o.category !== 'any' ? ` (${esc(o.category)})` : '';
        return { how: done ? (o.won ? 'Chain complete!' : 'The chain has ended.') : `Send a word${cat} starting with <b>${esc(o.next)}</b>.`, html: `<div class="mg-chips chain">${links}</div>${state.team && state.team.mode === 'relay' ? '' : `<div class="mg-row"><b>${o.length}/${o.goal}</b>${bar(pct(o.length, o.goal))}</div>`}` };
      }
      default: return { how: '', html: '' };
    }
  }

  function teamHtml(t) {
    if (!t) return '';
    const light = (r) => `<span class="mg-light" style="--c:${r.color}"></span>`;
    if (t.mode === 'platform-cup') {
      const head = t.finished ? (t.winners.length ? `${esc(t.winners.join(' & '))} wins the Platform Cup!` : 'Platform Cup complete') : `Platform Cup · ${t.round}/${t.maxRounds} rounds played`;
      return `<div class="mg-team"><div class="mg-thead">${head}</div><div class="mg-chips">${t.rows.map((r) => `<span class="mg-chip cup" style="--c:${r.color}">${light(r)}${badge(r.platform)}<b>${r.points} pts</b>${r.guest ? 'guest' : r.rate != null ? `${r.rate}%` : ''}</span>`).join('')}</div></div>`;
    }
    if (t.mode === 'relay') {
      const p = t.progress;
      return `<div class="mg-team"><div class="mg-thead">${light(t)}${t.progress.won ? 'Relay complete!' : `<span>${esc(t.label)}’s turn · <span id="mg-turn">${t.remainingSec}s</span> · next ${esc(t.next)}</span>`}</div><div class="mg-row"><b>${p.value}/${p.goal} ${esc(p.label)}</b>${bar(pct(p.value, p.goal), t.color)}</div>${chips(t.rows.map((r) => `${badge(r.platform)}${r.count}`))}</div>`;
    }
    return `<div class="mg-team"><div class="mg-thead">Chat ${t.chat} – ${t.vee} ${host()}</div>${t.rows.map((r) => `<div class="mg-row">${badge(r.platform)}${bar(r.rate, r.color)}<b>${r.rate}%</b></div>`).join('')}${t.rewardText ? `<div class="mg-note">If chat wins: ${esc(t.rewardText)}</div>` : ''}</div>`;
  }

  function miniHtml(g, team) {
    const idle = g.status === 'idle';
    const done = g.status === 'revealed';
    const timed = !idle && !done && g.status !== 'hold';
    const timer = timed ? '<span class="cg-timer" id="cg-timer"></span>' : '';
    const st = { idle: 'Standby', warning: 'Get ready', active: 'Live', grace: 'Last call', hold: 'Hold on', revealed: 'Results' }[g.phase || g.status] || '';
    let how = 'Waiting for the next round…';
    let body = '';
    let foot = '';
    if (!idle) {
      const b = miniBody(g);
      how = g.phase === 'warning' ? `Get ready! ${b.how}` : g.phase === 'grace' ? 'Time’s up! Collecting the last answers…' : b.how;
      body = b.html;
      if (done && g.results) {
        const r = g.results;
        const same = r.awarded.every((a) => a.points === r.points);
        foot = r.count
          ? `<div class="mg-foot"><b>${plural(r.count, 'viewer')} scored${same ? ` +${r.points} each` : ''}</b></div>${chips(r.awarded.slice(0, 4).map((a) => `${badge(plat(a.platform))}${esc(a.displayName)}`))}`
          : '<div class="mg-foot">No points this round.</div>';
      } else if (g.correctCount != null && !['save-the-candle', 'five-letter', 'word-chain'].includes(g.id)) {
        foot = `<div class="mg-foot"><b>${g.correctCount} got it</b> · ${g.participants} playing</div>${chips((g.teaser || []).map(esc))}`;
      } else if (g.id !== 'chat-favorites' || g.status === 'hold') {
        foot = `<div class="mg-foot">${g.participants} playing</div>`;
      }
    }
    const inner = `<div class="mg" data-game="${esc(g.id)}">${body}${foot}${team && team.mode === 'relay' && idle ? '' : teamHtml(team)}</div>`;
    const name = esc(g.label);
    switch (state.style) {
      case 'cards': return `<div class="game-top"><h2>${name}</h2>${timer}<span class="pill">${st}</span></div><p>${how}</p>${inner}`;
      case 'glow': return `<div class="kicker">${name} · ${st}</div>${timer}${inner}<p>${how}</p>`;
      case 'arcade': return `<div class="game-top"><h2>${name}</h2>${timer}<div class="round"><b>${st}</b></div></div><div class="game-main">${inner}<div class="game-bottom"><span>${how}</span></div></div>`;
      case 'cozy': return `<div class="game-top"><h2><span class="star">${SPARK}</span>${name}</h2>${timer}<span class="round">${st}</span></div><p>${how}</p>${inner}`;
      default: return `<div class="game-top"><span>${name}</span>${timer}<span class="game-status">${st}</span></div><div class="game-main"><p>${how}</p>${inner}</div>`;
    }
  }

  function renderMini() {
    const g = state.mini;
    const team = state.team;
    const key = JSON.stringify([{ ...g, remainingMs: 0 }, team && { ...team, remainingSec: 0 }]);
    if (key !== state.gameKey) {
      state.gameKey = key;
      renderWinner({});
      els.note.hidden = true;
      els.game.classList.add('mg-on');
      els.game.innerHTML = miniHtml(g, team);
      const inner = els.game.querySelector('.mg');
      const limit = mode === 'scene' ? 1040 - els.game.offsetTop : stage.clientHeight - 60;
      let zoom = 1;
      while (els.game.offsetHeight > limit && zoom > 0.5) { zoom -= 0.05; inner.style.zoom = zoom; }
    }
    const timer = els.game.querySelector('#cg-timer');
    if (timer) {
      const left = Math.ceil((g.remainingMs || 0) / 1000);
      timer.textContent = mmss(left);
      timer.classList.toggle('urgent', g.phase === 'active' && left <= 10 && !['save-the-candle', 'five-letter', 'word-chain'].includes(g.id));
    }
    const turn = els.game.querySelector('#mg-turn');
    if (turn && team) turn.textContent = `${team.remainingSec}s`;
  }

  function renderGame() {
    if (!els.game) return;
    if (state.mini) { renderMini(); return; }
    els.game.classList.remove('mg-on');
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
      const paint = () => { els.game.innerHTML = gameHtml(g, list.length ? ranksHtml(list) : ''); };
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
    if (st.wordGame) state.game = st.wordGame;
    state.mini = (st.games && st.games.active) || null;
    state.team = (st.games && st.games.team) || null;
    const tt = st.tiktok || {};
    state.error = tt.status === 'error' || (tt.status === 'reconnecting' && tt.error) ? tt.error || 'TikTok connection error' : '';
    if (st.overlayColors) { state.colors = st.overlayColors; applyColors(); }
    let force = false;
    if (st.overlayBrand && JSON.stringify(st.overlayBrand) !== JSON.stringify(state.brand)) { state.brand = st.overlayBrand; force = true; }
    const next = pinned || normalizeChatOverlayStyle(st.overlayStyle || state.style);
    if (mode === 'board') { setStyle(next); return; }
    const miniOn = Boolean(state.mini);
    if (state.style === 'arcade' && miniOn !== Boolean(state.miniBuilt)) force = true;
    state.miniBuilt = miniOn;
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
