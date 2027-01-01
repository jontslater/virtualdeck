/**
 * Tools → Chat Games (beta) panel.
 */
(function () {
  const state = {
    status: null,
    open: false,
  };

  function $(id) {
    return document.getElementById(id);
  }

  function api(name) {
    return window.electronAPI && window.electronAPI[name];
  }

  function featureName() {
    return (state.status && state.status.featureDisplayName) || 'Chat Games';
  }

  function openPanel() {
    const modal = $('chat-games-panel-modal');
    if (!modal) return;
    modal.classList.remove('hidden');
    state.open = true;
    void refresh();
  }

  function closePanel() {
    const modal = $('chat-games-panel-modal');
    if (!modal) return;
    modal.classList.add('hidden');
    state.open = false;
  }

  function setText(id, text) {
    const el = $(id);
    if (el) el.textContent = text == null ? '' : String(text);
  }

  function platformSpan(platform) {
    const p =
      platform === 'tiktok' ? 'tiktok' : platform === 'youtube' ? 'youtube' : 'twitch';
    return `<span class="cg-plat ${p}">${p}</span>`;
  }

  function formatMmSs(totalSec) {
    const sec = Math.max(0, Math.floor(Number(totalSec) || 0));
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${m}:${String(s).padStart(2, '0')}`;
  }

  function setDot(id, status) {
    const el = $(id);
    if (!el) return;
    el.setAttribute('data-status', status || 'idle');
  }

  function renderFeed(messages) {
    const box = $('cg-feed');
    if (!box) return;
    const rows = (messages || [])
      .slice(-60)
      .map(
        (m) =>
          `<div class="cg-feed-line">${platformSpan(m.platform)}<strong>${escapeHtml(
            m.displayName || m.user,
          )}</strong>: ${escapeHtml(m.message)}</div>`,
      )
      .join('');
    box.innerHTML = rows || '<div class="cg-feed-line">No messages yet.</div>';
    box.scrollTop = box.scrollHeight;
  }

  function renderGuesses(wg) {
    const box = $('cg-guesses');
    if (!box) return;
    if (!wg || !wg.topGuesses || !wg.topGuesses.length) {
      box.innerHTML = '<div class="cg-feed-line">No guesses yet.</div>';
      return;
    }
    box.innerHTML = wg.topGuesses
      .map(
        (g) =>
          `<div class="cg-feed-line"><strong>#${g.rank}</strong> ${escapeHtml(g.word)} — ${escapeHtml(
            g.displayName || g.user,
          )} ${platformSpan(g.platform)}</div>`,
      )
      .join('');
  }

  function renderLeaderboard(board) {
    const box = $('cg-leaderboard');
    if (!box) return;
    const top = (board && board.top) || [];
    if (!top.length) {
      box.innerHTML = '<div class="cg-feed-line">No winners yet.</div>';
      return;
    }
    box.innerHTML = top
      .map(
        (row) =>
          `<div class="cg-feed-line"><strong>#${row.rank}</strong> ${escapeHtml(
            row.displayName || row.user,
          )} ${platformSpan(row.platform)} — ${row.points || 0} pts · ${row.wins} win${row.wins === 1 ? '' : 's'}</div>`,
      )
      .join('');
  }


  const UNTIMED = ['save-the-candle', 'five-letter', 'word-chain'];
  const input = (id, ph, extra = '') => `<input id="${id}" class="preference-input" placeholder="${ph}" aria-label="${ph}" ${extra} />`;
  const row = (html) => `<div class="cg-row">${html}</div>`;
  const btn = (act, label, extra = '') => `<button type="button" class="action-btn secondary" data-act="${act}" ${extra}>${label}</button>`;
  const val = (id) => ($(id)?.value || '').trim();

  function gameExtras(id, games) {
    switch (id) {
      case 'emoji-riddles': return row(input('cg-emoji-custom', 'Your emojis (optional)') + input('cg-emoji-answer', 'Answer (separate others with commas)'));
      case 'finish-sentence': return row(`<label class="cg-field"><input type="checkbox" id="cg-finish-free" /> Free answers (you pick favorites)</label>${input('cg-custom-prompt', 'Your free-answer prompt (optional)')}`);
      case 'this-or-that': return row(input('cg-tot-a', 'Option 1 (optional)') + input('cg-tot-b', 'Option 2 (optional)'));
      case 'chat-favorites': return row(input('cg-custom-prompt', 'Your prompt (optional)'));
      case 'word-chain': return row(`<label class="cg-field">Category <select id="cg-chain-cat" class="preference-input"><option value="any">Any word</option>${(games.categories || []).map((c) => `<option value="${escapeHtml(c)}">${escapeHtml(c)}</option>`).join('')}</select></label>`);
      case 'call-it': return row(input('cg-call-prompt', 'What are we predicting?')) + row(input('cg-call-1', 'Outcome 1', 'value="Yes"') + input('cg-call-2', 'Outcome 2', 'value="No"') + input('cg-call-3', 'Outcome 3 (optional)'));
      default: return '';
    }
  }

  function startOptions(id) {
    switch (id) {
      case 'emoji-riddles': return { emojis: val('cg-emoji-custom'), answer: val('cg-emoji-answer') };
      case 'finish-sentence': return $('cg-finish-free')?.checked ? { mode: 'free', prompt: val('cg-custom-prompt') } : {};
      case 'this-or-that': return { a: val('cg-tot-a'), b: val('cg-tot-b') };
      case 'chat-favorites': return { prompt: val('cg-custom-prompt') };
      case 'word-chain': return { category: val('cg-chain-cat') };
      case 'call-it': return { prompt: val('cg-call-prompt'), outcomes: [1, 2, 3].map((n) => val(`cg-call-${n}`)).filter(Boolean) };
      default: return {};
    }
  }

  function setHtml(el, html) {
    if (el && el._html !== html) { el._html = html; el.innerHTML = html; }
  }

  function gameLine(g) {
    if (!g || g.status === 'idle') return 'Ready when you are. Press Start.';
    const t = formatMmSs(Math.ceil((g.remainingMs || 0) / 1000));
    const n = `${g.participants || 0} playing${g.correctCount != null && !UNTIMED.includes(g.id) ? ` · ${g.correctCount} correct` : ''}`;
    if (g.phase === 'warning') return `Get ready… answers open in ${t}`;
    if (g.phase === 'grace') return `Time's up. Waiting ${t} for slower chat · ${n}`;
    if (g.phase === 'active') return `Live · ${t} left · ${n}`;
    if (g.phase === 'hold') return { 'call-it': 'Predictions locked. What happened?', 'chat-favorites': 'Your turn! Guess what chat said.', 'finish-sentence': 'Pick up to 5 favorites, then press Reveal.' }[g.id] || 'Waiting for you.';
    const res = g.results || {};
    return `${g.answer ? `Answer: ${g.answer} · ` : 'Round over · '}${res.count || 0} viewer${res.count === 1 ? '' : 's'} scored`;
  }

  function teamLine(team, catalog) {
    if (!team) return '';
    const note = team.fallback ? 'Only one platform is connected, so this is Chat vs Vee. ' : '';
    if (team.mode === 'platform-cup') {
      const next = (catalog.find((c) => c.id === team.nextGame) || {}).label;
      const score = team.rows.map((r) => `${r.label} ${r.points}${r.guest ? ' (guest)' : ''}`).join(' · ');
      return `Platform Cup ${team.round}/${team.maxRounds}${score ? ` · ${score}` : ''} · ${team.finished ? `${team.winners.join(' & ') || 'No'} winner. Start begins a new cup.` : `Next: ${next}`}`;
    }
    if (team.mode === 'relay') return `Relay · ${team.label}'s turn (${team.remainingSec}s) · ${team.progress.value}/${team.progress.goal} ${team.progress.label}`;
    return `${note}Chat ${team.chat} – ${team.vee} Vee`;
  }

  function renderLive(g, panel) {
    const box = $('cg-game-live');
    if (!box) return;
    let html = '';
    const running = g && !['idle', 'revealed'].includes(g.status);
    if (running && g.id === 'call-it') {
      html = row((g.status === 'hold' || g.phase === 'grace' ? '' : btn('call-it-lock', 'Lock predictions')) + g.overlay.choices.map((c, i) => btn('call-it-mark', `✓ ${escapeHtml(c)}`, `data-i="${i}"`)).join(''));
    } else if (running && g.id === 'chat-favorites') {
      html = g.status === 'hold'
        ? row(input('cg-fav-vee', 'Your guess') + btn('favorites-vee-guesses', 'Guess')) + `<p>${g.overlay.hits}/${g.overlay.board.length} found. Press Reveal to show the rest.</p>`
        : row(btn('favorites-build', 'Close answers and start guessing'));
    } else if (running && g.id === 'finish-sentence' && g.overlay.free) {
      const list = (panel && panel.responses) || [];
      html = list.length ? `<div id="cg-picks">${list.map((r) => `<button type="button" class="cg-chip" data-act="pick" data-id="${escapeHtml(r.id)}" aria-pressed="${r.picked}">${escapeHtml(r.text)} · ${escapeHtml(r.name)}</button>`).join('')}</div>` : '<p>Answers from chat will show up here.</p>';
    }
    if (box._html !== html) {
      const keep = val('cg-fav-vee');
      const focused = document.activeElement && document.activeElement.id === 'cg-fav-vee';
      setHtml(box, html);
      const f = $('cg-fav-vee');
      if (f) { f.value = keep; if (focused) f.focus(); }
    }
  }

  function renderGames(status) {
    const games = status.games;
    const picker = $('cg-active-game');
    if (!games || !picker) return;
    const cfg = status.config || {};
    const id = status.activeGameId || 'word-guess';
    const catalog = games.catalog || [];
    setHtml(picker, catalog.map((c) => `<button type="button" data-game="${c.id}" title="${escapeHtml(c.description)}" aria-pressed="${c.id === id}">${escapeHtml(c.label)}</button>`).join(''));
    setText('cg-game-desc', (catalog.find((c) => c.id === id) || {}).description);
    const sync = (elId, v) => { const el = $(elId); if (el && document.activeElement !== el) el.value = String(v); };
    const mode = status.teamMode || 'none';
    sync('cg-team-mode', mode);
    sync('cg-fair-duration', cfg.roundDurationSec || 90);
    sync('cg-fair-grace', cfg.roundGraceSec || 15);
    sync('cg-points-correct', cfg.pointsPerCorrect || 10);
    const reward = $('cg-team-reward');
    reward.hidden = !(mode === 'chat-vs-vee' || (games.team && games.team.fallback));
    sync('cg-team-reward', cfg.teamRewardText || '');
    $('cg-round-settings').hidden = id === 'word-guess' || UNTIMED.includes(id);
    setText('cg-team-status', teamLine(games.team, catalog));
    const extra = $('cg-game-extra');
    if (extra.dataset.gameId !== id) { extra.dataset.gameId = id; extra.innerHTML = gameExtras(id, games); }
    if (status.gamePanel !== undefined) state.gamePanel = status.gamePanel;
    const g = games.active;
    if (g) {
      setText('cg-game-status-line', gameLine(g));
      const idle = g.status === 'idle';
      $('cg-game-start-btn').textContent = g.status === 'revealed' ? 'Next round' : 'Start';
      $('cg-game-skip-btn').disabled = idle;
      $('cg-game-reveal-btn').disabled = idle || g.status === 'revealed';
      $('cg-game-end-btn').disabled = idle;
    } else {
      setText('cg-game-status-line', $('cg-word-state')?.textContent || '');
      $('cg-game-start-btn').textContent = 'Start';
      ['skip', 'reveal', 'end'].forEach((k) => { $(`cg-game-${k}-btn`).disabled = false; });
    }
    renderLive(g, state.gamePanel);
  }

  async function gameControl(action, extra) {
    const err = $('cg-game-error');
    err.hidden = true;
    const result = await api('chatGamesControl')({ action, ...(extra || {}) });
    if (result && result.status) applyStatus(result.status); else await refresh();
    if (result && result.success === false && result.error) { err.textContent = result.error; err.hidden = false; }
    return result;
  }

  function wireGames() {
    const root = $('cg-play');
    if (!root) return;
    const cur = () => (state.status && state.status.activeGameId) || 'word-guess';
    const teamDriven = () => state.status && state.status.games && state.status.games.team && ['platform-cup', 'relay'].includes(state.status.games.team.mode);
    $('cg-active-game').addEventListener('click', (e) => {
      const b = e.target.closest('[data-game]');
      if (b) void gameControl('set-game', { gameId: b.dataset.game });
    });
    $('cg-team-mode').addEventListener('change', (e) => { e.target.blur(); void gameControl('set-team-mode', { teamMode: e.target.value }); });
    $('cg-team-reward').addEventListener('change', (e) => void savePartial({ teamRewardText: e.target.value }));
    [['cg-fair-duration', 'roundDurationSec'], ['cg-fair-grace', 'roundGraceSec'], ['cg-points-correct', 'pointsPerCorrect']].forEach(([id, key]) => {
      $(id).addEventListener('change', (e) => void savePartial({ [key]: Number(e.target.value) }));
    });
    ['start', 'skip', 'reveal', 'end'].forEach((k) => {
      $(`cg-game-${k}-btn`).addEventListener('click', async () => {
        const id = cur();
        if (id === 'word-guess' && !(k === 'start' && teamDriven())) {
          await gameControl(`word-${k}`, k === 'start' ? { durationSec: Number($('cg-round-duration')?.value || 180) } : {});
          return;
        }
        const res = await gameControl(`game-${k}`, k === 'start' ? startOptions(id) : {});
        if (k === 'start' && res && res.success && id !== 'call-it') $('cg-game-extra').querySelectorAll('input.preference-input').forEach((i) => { i.value = ''; });
      });
    });
    const live = $('cg-game-live');
    live.addEventListener('click', (e) => {
      const b = e.target.closest('[data-act]');
      if (!b) return;
      const act = b.dataset.act;
      if (act === 'pick') {
        const picked = new Set(((state.gamePanel && state.gamePanel.responses) || []).filter((r) => r.picked).map((r) => r.id));
        if (picked.has(b.dataset.id)) picked.delete(b.dataset.id); else picked.add(b.dataset.id);
        void gameControl('finish-favorites', { favorites: [...picked] });
      } else if (act === 'call-it-mark') void gameControl(act, { outcome: Number(b.dataset.i) });
      else if (act === 'favorites-vee-guesses') {
        const guesses = val('cg-fav-vee').split(',').map((s) => s.trim()).filter(Boolean);
        if (!guesses.length) return;
        $('cg-fav-vee').value = '';
        void gameControl(act, { guesses });
      } else void gameControl(act);
    });
    live.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && e.target.id === 'cg-fav-vee') live.querySelector('[data-act="favorites-vee-guesses"]').click();
    });
  }

  function escapeHtml(s) {
    return String(s || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function applyStatus(status) {
    state.status = status;
    if (!status) return;

    const titleText = $('chat-games-panel-title-text');
    if (titleText) titleText.textContent = featureName();

    const enabled = Boolean(status.enabled);
    const pill = $('cg-enabled-pill');
    if (pill) {
      pill.textContent = enabled ? 'Beta ON' : 'Beta OFF';
      pill.className = `cg-status-pill ${enabled ? 'on' : 'off'}`;
    }

    const cfg = status.config || {};
    const enabledToggle = $('cg-enabled-toggle');
    if (enabledToggle) enabledToggle.checked = Boolean(cfg.enabled);
    const testToggle = $('cg-test-mode-toggle');
    if (testToggle) testToggle.checked = Boolean(cfg.testMode);

    const plats = cfg.platforms || {};
    const twToggle = $('cg-plat-twitch');
    const tkToggle = $('cg-plat-tiktok');
    const ytToggle = $('cg-plat-youtube');
    if (twToggle && document.activeElement !== twToggle) twToggle.checked = plats.twitch !== false;
    if (tkToggle && document.activeElement !== tkToggle) tkToggle.checked = plats.tiktok !== false;
    if (ytToggle && document.activeElement !== ytToggle) ytToggle.checked = plats.youtube !== false;

    const userInput = $('cg-tiktok-username');
    if (userInput && document.activeElement !== userInput) {
      userInput.value = cfg.tiktokUsername || '';
    }
    // Only overwrite these inputs when the saved value changes, so status ticks keep typed text.
    const syncInput = (id, value) => {
      const el = $(id);
      if (!el || el.dataset.saved === (value || '')) return;
      el.dataset.saved = value || '';
      el.value = value || '';
    };
    syncInput('cg-yt-video-url', cfg.youtubeVideoUrl);

    const ytCreds = status.youtubeCredentials || (status.platforms && status.platforms.youtube && status.platforms.youtube.credentials) || {};
    syncInput('cg-yt-client-id', ytCreds.clientId);
    const secretInput = $('cg-yt-client-secret');
    if (secretInput) secretInput.placeholder = ytCreds.hasClientSecret ? 'Client Secret saved' : 'OAuth Client Secret';
    const keyInput = $('cg-yt-api-key');
    if (keyInput) keyInput.placeholder = ytCreds.hasApiKey ? 'API key saved' : 'API key (optional, public chat)';
    const oauthBtn = $('cg-yt-oauth-btn');
    if (oauthBtn) oauthBtn.textContent = ytCreds.hasRefreshToken ? 'Signed in (sign in again)' : 'Sign in with Google';

    const durationSelect = $('cg-round-duration');
    const durationSec =
      (cfg.wordGame && cfg.wordGame.roundDurationSec) ||
      (status.wordGame && status.wordGame.durationSec) ||
      180;
    if (durationSelect && document.activeElement !== durationSelect) {
      const value = String(durationSec);
      if ([...durationSelect.options].some((o) => o.value === value)) {
        durationSelect.value = value;
      }
    }

    setText(
      'cg-word-guess-url',
      status.wordGuessOverlayUrl || status.overlayUrl || 'http://127.0.0.1:8080/chat-games',
    );
    setText(
      'cg-leaderboard-url',
      status.leaderboardOverlayUrl || 'http://127.0.0.1:8080/leaderboard',
    );
    const styleSelect = $('cg-overlay-style');
    const style = status.overlayStyle || cfg.overlayStyle || 'clean';
    if (styleSelect) {
      for (const s of status.overlayStyles || []) {
        const opt = [...styleSelect.options].find((o) => o.value === s.id);
        if (opt && opt.textContent !== s.label) opt.textContent = s.label;
      }
      if (document.activeElement !== styleSelect) styleSelect.value = style;
    }
    setText('cg-scene-url', status.sceneOverlayUrl || 'http://127.0.0.1:8080/chat-games-scene');
    setText('cg-style-hint', `Overlays update live. Add ?style=${style} to an OBS URL to lock that source to this style.`);
    setText(
      'cg-combined-chat-url',
      status.combinedChatOverlayUrl || 'http://127.0.0.1:8080/combined-chat',
    );

    const tw = (status.platforms && status.platforms.twitch) || {};
    const tiktok = (status.platforms && status.platforms.tiktok) || status.tiktok || {};
    const youtube = (status.platforms && status.platforms.youtube) || status.youtube || {};

    setDot('cg-dot-twitch', tw.enabled === false ? 'off' : tw.status || 'idle');
    setDot('cg-dot-tiktok', tiktok.status || 'idle');
    setDot('cg-dot-youtube', youtube.status || 'idle');

    const twPill = $('cg-twitch-pill');
    if (twPill) {
      twPill.textContent = tw.enabled === false ? 'off' : tw.status || 'idle';
      twPill.className = `cg-status-pill ${tw.enabled !== false && tw.status === 'connected' ? 'on' : tw.status === 'error' ? 'err' : 'off'}`;
    }
    const tkPill = $('cg-tiktok-pill');
    if (tkPill) {
      tkPill.textContent = tiktok.status || 'idle';
      tkPill.className = `cg-status-pill ${
        tiktok.status === 'connected' ? 'on' : tiktok.status === 'error' ? 'err' : 'off'
      }`;
    }
    const ytPill = $('cg-youtube-pill');
    if (ytPill) {
      ytPill.textContent = String(youtube.status || 'idle').replace('_', ' ');
      ytPill.className = `cg-status-pill ${
        youtube.status === 'connected' ? 'on' : youtube.status === 'error' || youtube.status === 'auth_required' ? 'err' : 'off'
      }`;
    }
    setText('cg-tiktok-error', tiktok.error || '');
    setText('cg-youtube-error', youtube.error || '');
    setText(
      'cg-youtube-quota',
      youtube.quotaHint === 'quota_exceeded'
        ? 'Quota exceeded — polling paused.'
        : youtube.unitsUsedApprox
          ? `Approx. YouTube API units used this session: ${youtube.unitsUsedApprox}`
          : '',
    );

    const wg = status.wordGame || {};
    const timerEl = $('cg-word-timer');
    if (timerEl) {
      const remaining =
        wg.remainingSec != null ? wg.remainingSec : wg.durationSec != null ? wg.durationSec : durationSec;
      timerEl.textContent = formatMmSs(remaining);
      timerEl.classList.toggle('urgent', wg.status === 'active' && remaining <= 30);
    }

    setText(
      'cg-word-state',
      wg.preparing
        ? 'Preparing rankings…'
        : wg.status === 'active'
          ? `Round active (${wg.guessCount || 0} guesses) · ${formatMmSs(wg.remainingSec)}`
          : wg.status === 'revealed' && wg.winner
            ? 'Round won'
            : wg.status === 'revealed' && wg.timedOut
              ? "Time's up"
              : wg.status === 'revealed'
                ? 'Round ended'
                : 'No active round',
    );
    if (wg.winner) {
      setText(
        'cg-word-winner',
        `Winner: ${wg.winner.label || `${wg.winner.displayName || wg.winner.user} (${wg.winner.platform})`} — ${wg.winner.word}`,
      );
    } else {
      setText('cg-word-winner', '');
    }
    renderGuesses(wg);
    renderLeaderboard(status.leaderboard);
    renderGames(status);

    const notice = $('cg-third-party-notice');
    if (notice && status.thirdPartyNotice) notice.textContent = status.thirdPartyNotice;
  }

  async function refresh() {
    if (!api('chatGamesGetStatus')) return;
    try {
      const status = await api('chatGamesGetStatus')();
      applyStatus(status);
      const feed = await api('chatGamesGetFeed')(80);
      renderFeed(feed && feed.messages ? feed.messages : feed);
    } catch (err) {
      console.warn('[ChatGames UI] refresh failed', err);
    }
  }

  async function savePartial(patch) {
    if (!api('chatGamesSaveConfig')) return;
    const result = await api('chatGamesSaveConfig')(patch);
    if (result && result.status) applyStatus(result.status);
    else await refresh();
    return result;
  }

  async function control(action, extra) {
    if (!api('chatGamesControl')) return;
    const result = await api('chatGamesControl')({ action, ...(extra || {}) });
    if (result && result.status) applyStatus(result.status);
    else if (result && result.state) {
      if (!state.status) state.status = {};
      state.status.wordGame = result.state;
      applyStatus(state.status);
    } else await refresh();
    if (result && result.success === false && result.error) {
      if (typeof window.showCustomAlert === 'function') {
        window.showCustomAlert(result.error, 'error');
      } else {
        alert(result.error);
      }
    }
    return result;
  }

  async function copyText(text) {
    try {
      await navigator.clipboard.writeText(text || '');
    } catch {
      // ignore
    }
  }

  function wirePlatformToggles() {
    const savePlatforms = () => {
      void savePartial({
        platforms: {
          twitch: Boolean($('cg-plat-twitch')?.checked),
          tiktok: Boolean($('cg-plat-tiktok')?.checked),
          youtube: Boolean($('cg-plat-youtube')?.checked),
        },
      });
    };
    $('cg-plat-twitch')?.addEventListener('change', savePlatforms);
    $('cg-plat-tiktok')?.addEventListener('change', savePlatforms);
    $('cg-plat-youtube')?.addEventListener('change', savePlatforms);
  }

  function wire() {
    $('menu-tools-chat-games')?.addEventListener('click', (e) => {
      e.preventDefault();
      openPanel();
    });
    $('chat-games-panel-close')?.addEventListener('click', closePanel);
    $('chat-games-panel-backdrop')?.addEventListener('click', closePanel);

    $('cg-enabled-toggle')?.addEventListener('change', (e) => {
      void savePartial({ enabled: Boolean(e.target.checked) });
    });
    $('cg-test-mode-toggle')?.addEventListener('change', (e) => {
      void savePartial({ testMode: Boolean(e.target.checked) });
    });
    wirePlatformToggles();
    $('cg-overlay-style')?.addEventListener('change', (e) => {
      void savePartial({ overlayStyle: e.target.value });
    });
    wireGames();

    $('cg-save-tiktok-btn')?.addEventListener('click', () => {
      const username = ($('cg-tiktok-username')?.value || '').trim().replace(/^@/, '');
      void savePartial({ tiktokUsername: username }).then(() => {
        if (username) void control('connect-tiktok', { username });
        else void control('disconnect-tiktok');
      });
    });
    $('cg-disconnect-tiktok-btn')?.addEventListener('click', () => void control('disconnect-tiktok'));

    const saveYouTubeCreds = async () => {
      const result = await control('youtube-save-credentials', {
        clientId: $('cg-yt-client-id')?.value || '',
        clientSecret: $('cg-yt-client-secret')?.value || '',
        apiKey: $('cg-yt-api-key')?.value || '',
      });
      if (result && result.success) {
        $('cg-yt-client-secret').value = '';
        $('cg-yt-api-key').value = '';
      }
      return result;
    };
    $('cg-yt-save-creds-btn')?.addEventListener('click', () => void saveYouTubeCreds());
    $('cg-yt-oauth-btn')?.addEventListener('click', () =>
      void saveYouTubeCreds().then(() => control('youtube-oauth')),
    );
    $('cg-yt-signout-btn')?.addEventListener('click', () => void control('youtube-sign-out'));
    $('cg-yt-connect-btn')?.addEventListener('click', () => {
      const videoUrl = ($('cg-yt-video-url')?.value || '').trim();
      void saveYouTubeCreds().then(() => control('connect-youtube', { videoUrl }));
    });
    $('cg-yt-disconnect-btn')?.addEventListener('click', () => void control('disconnect-youtube'));

    $('cg-inject-burst-btn')?.addEventListener('click', () => void control('inject-test-burst'));
    $('cg-word-start-btn')?.addEventListener('click', () => {
      const durationSec = Number($('cg-round-duration')?.value || 180);
      void control('word-start', { durationSec });
    });
    $('cg-word-skip-btn')?.addEventListener('click', () => void control('word-skip'));
    $('cg-word-reveal-btn')?.addEventListener('click', () => void control('word-reveal'));
    $('cg-reset-leaderboard-btn')?.addEventListener('click', () => void control('reset-leaderboard'));
    $('cg-round-duration')?.addEventListener('change', (e) => {
      const durationSec = Number(e.target.value || 180);
      void control('set-round-duration', { durationSec });
    });
    $('cg-open-word-guess-btn')?.addEventListener('click', () => void control('open-word-guess-overlay'));
    $('cg-open-leaderboard-btn')?.addEventListener('click', () => void control('open-leaderboard-overlay'));
    $('cg-open-combined-chat-btn')?.addEventListener('click', () =>
      void control('open-combined-chat-overlay'),
    );
    $('cg-copy-word-guess-url-btn')?.addEventListener('click', () => {
      void copyText($('cg-word-guess-url')?.textContent || '');
    });
    $('cg-copy-leaderboard-url-btn')?.addEventListener('click', () => {
      void copyText($('cg-leaderboard-url')?.textContent || '');
    });
    $('cg-copy-scene-url-btn')?.addEventListener('click', () =>
      copyText($('cg-scene-url')?.textContent),
    );
    $('cg-open-scene-btn')?.addEventListener('click', () => void control('open-scene-overlay'));
    $('cg-copy-combined-chat-url-btn')?.addEventListener('click', () => {
      void copyText($('cg-combined-chat-url')?.textContent || '');
    });

    if (api('onChatGamesStatus')) {
      api('onChatGamesStatus')((status) => {
        applyStatus(status);
      });
    }
    // Twitch connection changes happen outside Chat Games, so poll while the panel is open.
    setInterval(() => {
      const modal = $('chat-games-panel-modal');
      if (!modal || modal.classList.contains('hidden') || !api('chatGamesGetStatus')) return;
      Promise.resolve(api('chatGamesGetStatus')())
        .then((status) => {
          const prev = state.status && state.status.platforms && state.status.platforms.twitch;
          const next = status && status.platforms && status.platforms.twitch;
          if (next && (!prev || prev.status !== next.status)) applyStatus(status);
        })
        .catch(() => {});
    }, 4000);

    if (api('onChatGamesChat')) {
      api('onChatGamesChat')((payload) => {
        if (payload && payload.feed) renderFeed(payload.feed);
      });
    }
    if (api('onChatGamesWordGame')) {
      api('onChatGamesWordGame')((wg) => {
        if (!state.status) state.status = {};
        state.status.wordGame = wg;
        if (wg && wg.leaderboard) state.status.leaderboard = wg.leaderboard;
        applyStatus(state.status);
      });
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', wire);
  } else {
    wire();
  }

  window.vdChatGamesPanel = { open: openPanel, close: closePanel, refresh };
})();
