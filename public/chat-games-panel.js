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
    const p = platform === 'tiktok' ? 'tiktok' : 'twitch';
    return `<span class="cg-plat ${p}">${p}</span>`;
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
    const userInput = $('cg-tiktok-username');
    if (userInput && document.activeElement !== userInput) {
      userInput.value = cfg.tiktokUsername || '';
    }

    setText('cg-overlay-url', status.overlayUrl || 'http://127.0.0.1:8080/chat-games');

    const tiktok = status.tiktok || {};
    const tkPill = $('cg-tiktok-pill');
    if (tkPill) {
      tkPill.textContent = `TikTok: ${tiktok.status || 'idle'}`;
      tkPill.className = `cg-status-pill ${
        tiktok.status === 'connected' ? 'on' : tiktok.status === 'error' ? 'err' : 'off'
      }`;
    }
    setText('cg-tiktok-error', tiktok.error || '');

    const wg = status.wordGame || {};
    setText(
      'cg-word-state',
      wg.preparing
        ? 'Preparing rankings…'
        : wg.status === 'active'
          ? `Round active (${wg.guessCount || 0} guesses)`
          : wg.status === 'revealed'
            ? `Revealed: ${wg.secretRevealed || '—'}`
            : 'No active round',
    );
    if (wg.winner) {
      setText(
        'cg-word-winner',
        `Winner: ${wg.winner.displayName || wg.winner.user} (${wg.winner.word})`,
      );
    } else {
      setText('cg-word-winner', '');
    }
    renderGuesses(wg);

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
    else await refresh();
    if (result && result.success === false && result.error) {
      if (typeof window.showCustomAlert === 'function') {
        window.showCustomAlert(result.error, 'error');
      } else {
        alert(result.error);
      }
    }
    return result;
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
    $('cg-save-tiktok-btn')?.addEventListener('click', () => {
      const username = ($('cg-tiktok-username')?.value || '').trim().replace(/^@/, '');
      void savePartial({ tiktokUsername: username }).then(() => {
        if (username) void control('connect-tiktok', { username });
        else void control('disconnect-tiktok');
      });
    });
    $('cg-disconnect-tiktok-btn')?.addEventListener('click', () => void control('disconnect-tiktok'));
    $('cg-inject-burst-btn')?.addEventListener('click', () => void control('inject-test-burst'));
    $('cg-word-start-btn')?.addEventListener('click', () => void control('word-start'));
    $('cg-word-skip-btn')?.addEventListener('click', () => void control('word-skip'));
    $('cg-word-reveal-btn')?.addEventListener('click', () => void control('word-reveal'));
    $('cg-open-overlay-btn')?.addEventListener('click', () => void control('open-overlay-window'));
    $('cg-copy-url-btn')?.addEventListener('click', async () => {
      const url = $('cg-overlay-url')?.textContent || '';
      try {
        await navigator.clipboard.writeText(url);
      } catch {
        // ignore
      }
    });

    if (api('onChatGamesStatus')) {
      api('onChatGamesStatus')((status) => {
        applyStatus(status);
      });
    }
    if (api('onChatGamesChat')) {
      api('onChatGamesChat')((payload) => {
        if (payload && payload.feed) renderFeed(payload.feed);
      });
    }
    if (api('onChatGamesWordGame')) {
      api('onChatGamesWordGame')((wg) => {
        if (!state.status) state.status = {};
        state.status.wordGame = wg;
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
