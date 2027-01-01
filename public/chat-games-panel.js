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

  function openExternalUrl(url) {
    const target = String(url || '').trim();
    if (!target) return;
    if (window.electronAPI && typeof window.electronAPI.openExternalUrl === 'function') {
      void window.electronAPI.openExternalUrl(target);
      return;
    }
    window.open(target, '_blank', 'noopener,noreferrer');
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
    const intro = $('cg-yt-intro');
    if (intro && ytCreds.hasBuiltInOAuth && !ytCreds.clientId) {
      intro.textContent =
        'Click Sign in with Google (VirtualDeck app). Advanced credentials are optional.';
    }
    const adv = $('cg-yt-advanced-oauth');
    if (adv && ytCreds.hasBuiltInOAuth && !ytCreds.clientId && !ytCreds.hasApiKey) {
      adv.open = false;
    }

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
    if (result && result.warning) {
      if (typeof window.showCustomAlert === 'function') {
        window.showCustomAlert(result.warning, 'info');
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
    const maybeSaveAdvancedCreds = async () => {
      const clientId = ($('cg-yt-client-id')?.value || '').trim();
      const clientSecret = ($('cg-yt-client-secret')?.value || '').trim();
      const apiKey = ($('cg-yt-api-key')?.value || '').trim();
      if (!clientId && !clientSecret && !apiKey) return null;
      return saveYouTubeCreds();
    };

    $('cg-yt-save-creds-btn')?.addEventListener('click', () => void saveYouTubeCreds());
    $('cg-yt-oauth-btn')?.addEventListener('click', () =>
      void maybeSaveAdvancedCreds().then(() => control('youtube-oauth')),
    );
    $('cg-yt-signout-btn')?.addEventListener('click', () => void control('youtube-sign-out'));
    $('cg-yt-connect-btn')?.addEventListener('click', () => {
      const videoUrl = ($('cg-yt-video-url')?.value || '').trim();
      void maybeSaveAdvancedCreds().then(() => control('connect-youtube', { videoUrl }));
    });
    document.addEventListener('click', (e) => {
      const link = e.target && e.target.closest && e.target.closest('.cg-external-link');
      if (!link) return;
      e.preventDefault();
      openExternalUrl(link.getAttribute('data-external-url'));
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
