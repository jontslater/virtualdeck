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
          )} ${platformSpan(row.platform)} — ${row.wins} win${row.wins === 1 ? '' : 's'}</div>`,
      )
      .join('');
  }


  function renderGameExtra(status) {
    const box = $('cg-game-extra');
    if (!box) return;
    const id = status.activeGameId || 'word-guess';
    if (box.dataset.gameId === id) return;
    box.dataset.gameId = id;
    if (id === 'word-guess') {
      box.innerHTML = '<p style="margin:0;font-size:12px;color:var(--text-secondary);">Word Guess uses the controls in the Word Guess section below.</p>';
      return;
    }
    if (id === 'emoji-riddles') {
      box.innerHTML = `<label>Custom emoji puzzle <input id="cg-emoji-custom" class="preference-input" placeholder="🌧️🐈🐕 = raining cats and dogs" style="width:100%;margin-top:4px;" /></label>`;
      return;
    }
    if (id === 'finish-sentence') {
      box.innerHTML = `<label><input type="checkbox" id="cg-finish-free" /> Free-answer mode (Vee picks favorites)</label>
        <input id="cg-finish-favorites" class="preference-input" placeholder="Favorite answers to highlight (comma-separated)" />
        <button type="button" id="cg-finish-fav-btn" class="action-btn secondary">Highlight favorites</button>`;
      $('cg-finish-fav-btn')?.addEventListener('click', () => {
        const fav = ($('cg-finish-favorites')?.value || '').split(',').map((s)=>s.trim()).filter(Boolean);
        void control('finish-favorites', { favorites: fav });
      }, { once: true });
      return;
    }
    if (id === 'chat-favorites') {
      box.innerHTML = `<button type="button" id="cg-fav-build-btn" class="action-btn secondary">Build board from chat</button>
        <input id="cg-fav-vee" class="preference-input" placeholder="Vee guesses (comma-separated)" />
        <button type="button" id="cg-fav-guess-btn" class="action-btn secondary">Submit Vee guesses</button>`;
      $('cg-fav-build-btn')?.addEventListener('click', () => void control('favorites-build'), { once:true });
      $('cg-fav-guess-btn')?.addEventListener('click', () => {
        const guesses=($('cg-fav-vee')?.value||'').split(',').map(s=>s.trim()).filter(Boolean);
        void control('favorites-vee-guesses', { guesses });
      }, { once:true });
      return;
    }
    if (id === 'call-it') {
      box.innerHTML = `<input id="cg-call-prompt" class="preference-input" placeholder="Prediction prompt" />
        <input id="cg-call-outcomes" class="preference-input" placeholder="Outcomes (comma-separated, 2–3)" value="Yes,No" />
        <button type="button" id="cg-call-lock-btn" class="action-btn secondary">Lock votes</button>
        <input id="cg-call-mark" class="preference-input" placeholder="Correct outcome text or 1/2/3" />
        <button type="button" id="cg-call-mark-btn" class="action-btn secondary">Mark correct</button>`;
      $('cg-call-lock-btn')?.addEventListener('click', () => void control('call-it-lock'), { once:true });
      $('cg-call-mark-btn')?.addEventListener('click', () => void control('call-it-mark', { outcome: $('cg-call-mark')?.value }), { once:true });
      return;
    }
    box.innerHTML = '<p style="margin:0;font-size:12px;color:var(--text-secondary);">Start a round, then chat plays with plain messages. Fair rounds use a warning + grace window for YouTube lag.</p>';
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
    const gameSelect = $('cg-active-game');
    const games = (status.games && status.games.catalog) || [];
    if (gameSelect) {
      const cur = status.activeGameId || cfg.activeGameId || 'word-guess';
      if (!gameSelect.options.length && games.length) {
        gameSelect.innerHTML = games.map((g) => `<option value="${g.id}">${g.label}</option>`).join('');
      }
      if (document.activeElement !== gameSelect) gameSelect.value = cur;
    }
    const teamSelect = $('cg-team-mode');
    if (teamSelect && document.activeElement !== teamSelect) teamSelect.value = status.teamMode || cfg.teamMode || 'none';
    const fairDur = $('cg-fair-duration');
    if (fairDur && document.activeElement !== fairDur) fairDur.value = String(cfg.roundDurationSec || 90);
    const fairGrace = $('cg-fair-grace');
    if (fairGrace && document.activeElement !== fairGrace) fairGrace.value = String(cfg.roundGraceSec || 15);
    const pts = $('cg-points-correct');
    if (pts && document.activeElement !== pts) pts.value = String(cfg.pointsPerCorrect || 10);
    const active = status.games && status.games.active;
    const line = $('cg-game-status-line');
    if (line && active) {
      line.textContent = `${active.label || status.activeGameId}: ${active.status || 'idle'}${active.phase ? ' · '+active.phase : ''}${active.correctCount!=null ? ' · '+active.correctCount+' correct' : ''}`;
    }
    renderGameExtra(status);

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
    $('cg-active-game')?.addEventListener('change', (e) => {
      void control('set-game', { gameId: e.target.value });
    });
    $('cg-team-mode')?.addEventListener('change', (e) => {
      void control('set-team-mode', { teamMode: e.target.value, rewardText: $('cg-team-reward')?.value });
    });
    $('cg-fair-duration')?.addEventListener('change', (e) => {
      void savePartial({ roundDurationSec: Number(e.target.value) || 90 });
    });
    $('cg-fair-grace')?.addEventListener('change', (e) => {
      void savePartial({ roundGraceSec: Number(e.target.value) || 15 });
    });
    $('cg-points-correct')?.addEventListener('change', (e) => {
      void savePartial({ pointsPerCorrect: Number(e.target.value) || 10 });
    });
    $('cg-game-start-btn')?.addEventListener('click', () => {
      const id = $('cg-active-game')?.value || 'word-guess';
      if (id === 'word-guess') { void control('word-start'); return; }
      const extra = {};
      if (id === 'emoji-riddles') {
        const raw = $('cg-emoji-custom')?.value || '';
        const m = raw.match(/^(.+?)\s*=\s*(.+)$/);
        if (m) { extra.emojis = m[1].trim(); extra.answer = m[2].trim(); }
      }
      if (id === 'finish-sentence' && $('cg-finish-free')?.checked) extra.mode = 'free';
      if (id === 'call-it') {
        extra.prompt = $('cg-call-prompt')?.value || 'Call it!';
        extra.outcomes = ($('cg-call-outcomes')?.value || 'Yes,No').split(',').map((s)=>s.trim()).filter(Boolean);
      }
      void control('game-start', extra);
    });
    $('cg-game-skip-btn')?.addEventListener('click', () => {
      const id = $('cg-active-game')?.value;
      void control(id === 'word-guess' ? 'word-skip' : 'game-skip');
    });
    $('cg-game-reveal-btn')?.addEventListener('click', () => {
      const id = $('cg-active-game')?.value;
      void control(id === 'word-guess' ? 'word-reveal' : 'game-reveal');
    });
    $('cg-game-end-btn')?.addEventListener('click', () => {
      const id = $('cg-active-game')?.value;
      void control(id === 'word-guess' ? 'word-end' : 'game-end');
    });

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
