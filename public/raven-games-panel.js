/**
 * Raven VTuber games panel (D&D, trivia, Word Guess) — gated by __VD_RAVEN_VTUBER_GAMES__.
 */
(function (global) {
  const lib = global.__ravenGamesLib || null;

  function enabled() {
    return global.__VD_RAVEN_VTUBER_GAMES__ === true;
  }

  function $(id) {
    return document.getElementById(id);
  }

  function dndBase() {
    return (lib && lib.defaultDndApiBase()) || 'http://localhost:3007';
  }

  function wordGuessBase() {
    return (lib && lib.defaultWordGuessApiBase()) || 'http://localhost:3011';
  }

  async function getTriviaBase() {
    if (typeof global.vdRavenGamesGetTriviaApiBase === 'function') {
      return global.vdRavenGamesGetTriviaApiBase();
    }
    return 'http://localhost:3010';
  }

  function formatConflict(body) {
    return lib ? lib.formatGameConflictMessage(body) : (body && body.error) || 'Another Raven game is already running.';
  }

  function dndModeActive(body) {
    return lib && lib.isDndModeActiveFromStatus ? lib.isDndModeActiveFromStatus(body) : !!(body && (body.dndModeActive || body.isDndMode));
  }

  async function copyText(text) {
    try {
      await navigator.clipboard.writeText(text);
      if (typeof showCustomAlert === 'function') showCustomAlert('Copied overlay URL', 'success');
    } catch (e) {
      // ignore
    }
  }

  function wireCopyButtons() {
    document.querySelectorAll('[data-raven-games-copy]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const target = btn.getAttribute('data-raven-games-copy');
        const el = target ? $(target) : null;
        if (el && el.textContent) copyText(el.textContent.trim());
      });
    });
  }

  function mountExistingPanels() {
    const dndHost = $('raven-games-dnd-host');
    const dndPanel = $('dnd-campaign-panel');
    if (dndHost && dndPanel && dndPanel.parentElement !== dndHost) {
      dndHost.appendChild(dndPanel);
    }

    const startHost = $('raven-games-trivia-start-host');
    const activeHost = $('raven-games-trivia-active-host');
    const startPanel = $('trivia-start-panel');
    const activePanel = $('trivia-active-panel');
    if (startHost && startPanel && startPanel.parentElement !== startHost) {
      startHost.appendChild(startPanel);
    }
    if (activeHost && activePanel && activePanel.parentElement !== activeHost) {
      activeHost.appendChild(activePanel);
    }
  }

  function setLockBanner(message) {
    const el = $('raven-games-lock-banner');
    if (!el) return;
    if (message) {
      el.textContent = message;
      el.classList.add('is-visible');
    } else {
      el.textContent = '';
      el.classList.remove('is-visible');
    }
  }

  async function discoverControllerBase() {
    const candidates = [];
    try {
      const stored = global.localStorage && global.localStorage.getItem('AI_STATUS_API_BASE_URL');
      if (stored) candidates.push(String(stored).replace(/\/+$/, ''));
    } catch (e) {
      // ignore
    }
    ['http://localhost:3004', 'http://localhost:3014'].forEach((url) => {
      if (!candidates.includes(url)) candidates.push(url);
    });
    for (const base of candidates) {
      try {
        const controller = new AbortController();
        const t = setTimeout(() => controller.abort(), 2000);
        const r = await fetch(`${base}/api/ai/status`, { signal: controller.signal });
        clearTimeout(t);
        if (r.ok) {
          try {
            global.localStorage.setItem('AI_STATUS_API_BASE_URL', base);
          } catch (e) {
            // ignore
          }
          return base;
        }
      } catch (e) {
        // try next
      }
    }
    return null;
  }

  async function probeRavenController() {
    const conn = $('raven-games-connection');
    const base = await discoverControllerBase();
    if (base) {
      if (conn) {
        conn.textContent = 'Raven controller is responding.';
        conn.classList.remove('raven-games-panel__connection--error');
      }
      return true;
    }
    if (conn) {
      conn.textContent =
        'Raven is not responding on the controller API (ports 3004 / 3014). Start Raven from the Raven menu, then try again.';
      conn.classList.add('raven-games-panel__connection--error');
    }
    return false;
  }

  let wordGuessApiMissing = false;

  async function probeWordGuessApi() {
    const hint = $('raven-games-word-guess-api-hint');
    const controls = [
      $('raven-games-word-guess-start'),
      $('raven-games-word-guess-stop'),
      $('raven-games-word-guess-duration'),
      $('raven-games-word-guess-autoloop'),
    ];
    try {
      const controller = new AbortController();
      const t = setTimeout(() => controller.abort(), 1500);
      const r = await fetch(`${wordGuessBase()}/api/word-guess/health`, { signal: controller.signal });
      clearTimeout(t);
      wordGuessApiMissing = !r.ok;
    } catch (e) {
      wordGuessApiMissing = true;
    }
    const msg = wordGuessApiMissing
      ? 'Word Guess API not available on port 3011. Stage AITuber with Word Guess (PRs #16/#17) and restart Raven.'
      : '';
    if (hint) hint.textContent = msg;
    controls.forEach((el) => {
      if (el && wordGuessApiMissing) el.setAttribute('disabled', 'disabled');
      else if (el) el.removeAttribute('disabled');
    });
    return !wordGuessApiMissing;
  }

  async function refreshOverlayUrlLabels() {
    const triviaBase = await getTriviaBase();
    const dnd = (lib && lib.overlayUrlsForGame('dnd', dndBase())) || { party: `${dndBase()}/overlay/party` };
    const trivia =
      (lib && lib.overlayUrlsForGame('trivia', triviaBase)) || { trivia: `${triviaBase}/overlay/trivia` };
    const wg =
      (lib && lib.overlayUrlsForGame('wordGuess', wordGuessBase())) || {
        game: `${wordGuessBase()}/overlay/word-guess`,
        leaderboard: `${wordGuessBase()}/overlay/word-guess-leaderboard`,
      };
    const map = {
      'raven-games-dnd-overlay-url': dnd.party,
      'raven-games-trivia-overlay-url': trivia.trivia,
      'raven-games-word-guess-overlay-url': wg.game,
      'raven-games-word-guess-lb-overlay-url': wg.leaderboard,
    };
    Object.keys(map).forEach((id) => {
      const el = $(id);
      if (el) el.textContent = map[id];
    });
  }

  function renderWordGuessStatus(data) {
    const statusEl = $('raven-games-word-guess-status-text');
    const timerEl = $('raven-games-word-guess-timer');
    const secretEl = $('raven-games-word-guess-secret');
    if (!statusEl || !timerEl) return;

    const sanitized = lib && lib.publicWordGuessStatus ? lib.publicWordGuessStatus(data) : data;
    const sessionActive =
      lib && lib.isWordGuessSessionActive
        ? lib.isWordGuessSessionActive(sanitized)
        : !!(sanitized && sanitized.active);
    const wg = sanitized && sanitized.wordGame ? sanitized.wordGame : {};
    const status = wg.status || 'idle';
    const roundBusy =
      lib && lib.wordGuessRoundBusy
        ? lib.wordGuessRoundBusy(sanitized)
        : status === 'active' || status === 'preparing';

    statusEl.textContent =
      status === 'idle'
        ? sessionActive
          ? 'Session active — ready for next round.'
          : 'No round running.'
        : status === 'preparing'
          ? 'Preparing round…'
          : status === 'active'
            ? `Round active · ${wg.guessCount || 0} guesses`
            : wg.winner
              ? `Revealed · winner: ${wg.winner.displayName || wg.winner.user || '?'}`
              : 'Round ended';

    const remaining = wg.remainingSec != null ? wg.remainingSec : wg.durationSec;
    timerEl.textContent = roundBusy
      ? lib
        ? lib.formatWordGuessTimer(remaining)
        : String(remaining || '—')
      : '—';

    if (secretEl) {
      if (status === 'revealed' && wg.secretRevealed) {
        secretEl.textContent = `Secret word: ${wg.secretRevealed}`;
        secretEl.style.display = 'block';
      } else {
        secretEl.textContent = '';
        secretEl.style.display = 'none';
      }
    }

    const startBtn = $('raven-games-word-guess-start');
    const stopBtn = $('raven-games-word-guess-stop');
    if (wordGuessApiMissing) return;
    if (startBtn) startBtn.disabled = sessionActive && roundBusy;
    if (stopBtn) stopBtn.disabled = !sessionActive;
  }

  async function pollGamesStatus() {
    const panel = $('raven-games-panel');
    if (!panel || panel.classList.contains('hidden')) return false;

    await probeRavenController();
    await probeWordGuessApi();

    let activeGame = null;
    let lockMessage = null;

    try {
      const wgRes = await fetch(`${wordGuessBase()}/api/word-guess/status`, { cache: 'no-store' });
      if (wgRes.ok) {
        const wgData = await wgRes.json();
        renderWordGuessStatus(wgData);
        if (wgData && wgData.active) activeGame = 'Word Guess';
      } else {
        renderWordGuessStatus(null);
      }
    } catch (e) {
      renderWordGuessStatus(null);
    }

    try {
      const triviaBase = await getTriviaBase();
      const tr = await fetch(`${triviaBase}/api/trivia/status`, { cache: 'no-store' });
      if (tr.ok) {
        const tData = await tr.json();
        if (tData && tData.active) activeGame = activeGame || 'Trivia';
      }
    } catch (e) {
      // ignore
    }

    try {
      const dr = await fetch(`${dndBase()}/api/dnd/mode/status`, { cache: 'no-store' });
      if (dr.ok) {
        const dData = await dr.json();
        if (dndModeActive(dData)) activeGame = activeGame || 'D&D';
      }
    } catch (e) {
      // ignore
    }

    if (activeGame) {
      lockMessage = `Active game: ${activeGame}. Stop it before starting another (only one Raven game at a time).`;
    }
    setLockBanner(lockMessage);
    return true;
  }

  async function fetchWordGuessStatus() {
    try {
      const r = await fetch(`${wordGuessBase()}/api/word-guess/status`, { cache: 'no-store' });
      if (!r.ok) return null;
      return r.json();
    } catch (e) {
      return null;
    }
  }

  async function startWordGuess() {
    if (wordGuessApiMissing) return;
    const durationInput = $('raven-games-word-guess-duration');
    const autoLoopInput = $('raven-games-word-guess-autoloop');
    const roundDurationSec = durationInput ? parseInt(durationInput.value, 10) : 180;
    const autoLoop = autoLoopInput ? !!autoLoopInput.checked : true;
    const startBtn = $('raven-games-word-guess-start');
    if (startBtn) {
      startBtn.disabled = true;
      startBtn.textContent = 'Starting…';
    }
    try {
      const prior = await fetchWordGuessStatus();
      const sessionActive =
        lib && lib.isWordGuessSessionActive
          ? lib.isWordGuessSessionActive(prior)
          : !!(prior && prior.active);
      const roundEnded =
        lib && lib.wordGuessRoundEnded ? lib.wordGuessRoundEnded(prior) : !lib || !lib.wordGuessRoundBusy(prior);

      if (sessionActive && roundEnded && !autoLoop) {
        await fetch(`${wordGuessBase()}/api/word-guess/stop`, { method: 'POST' });
      }

      const res = await fetch(`${wordGuessBase()}/api/word-guess/start`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ roundDurationSec, autoLoop }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        alert(formatConflict(body));
        return;
      }
      renderWordGuessStatus(body.status || body);
    } catch (e) {
      alert('Could not start Word Guess. Is Raven running with the Word Guess API on port 3011?');
    } finally {
      if (startBtn) {
        startBtn.textContent = 'Start round';
      }
      pollGamesStatus();
    }
  }

  async function stopWordGuess() {
    if (wordGuessApiMissing) return;
    try {
      await fetch(`${wordGuessBase()}/api/word-guess/stop`, { method: 'POST' });
    } catch (e) {
      // ignore
    }
    pollGamesStatus();
  }

  function wireWordGuessControls() {
    const startBtn = $('raven-games-word-guess-start');
    const stopBtn = $('raven-games-word-guess-stop');
    const autoLoopInput = $('raven-games-word-guess-autoloop');
    if (autoLoopInput && !autoLoopInput.hasAttribute('checked')) {
      autoLoopInput.checked = true;
    }
    if (startBtn) startBtn.addEventListener('click', () => startWordGuess());
    if (stopBtn) stopBtn.addEventListener('click', () => stopWordGuess());
  }

  function startPolling() {
    if (global.vdPoll && global.vdPoll.createAdaptivePoll) {
      global.vdPoll
        .createAdaptivePoll({
          baseIntervalMs: 3000,
          maxIntervalMs: 15000,
          when: () => {
            const panel = $('raven-games-panel');
            return panel && !panel.classList.contains('hidden');
          },
          tick: pollGamesStatus,
        })
        .start();
    } else {
      setInterval(() => pollGamesStatus(), 5000);
    }
  }

  function init() {
    if (!enabled()) {
      const panel = $('raven-games-panel');
      if (panel) panel.classList.add('hidden');
      return;
    }

    document.documentElement.classList.add('vd-raven-vtuber-games');
    const menuItem = $('menu-look-raven-games');
    if (menuItem) menuItem.classList.remove('hidden');
    mountExistingPanels();
    if (typeof global.applyRavenGamesPanelVisibility === 'function') {
      let prefs = {};
      try {
        prefs = JSON.parse(global.localStorage.getItem('vdVisibility') || '{}');
      } catch (e) {
        prefs = {};
      }
      global.applyRavenGamesPanelVisibility(prefs);
    }
    wireCopyButtons();
    wireWordGuessControls();
    refreshOverlayUrlLabels().catch(() => {});
    startPolling();

    const panel = $('raven-games-panel');
    if (panel) {
      const obs = new MutationObserver(() => {
        if (!panel.classList.contains('hidden')) {
          pollGamesStatus();
          refreshOverlayUrlLabels().catch(() => {});
        }
      });
      obs.observe(panel, { attributes: true, attributeFilter: ['class'] });
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})(typeof window !== 'undefined' ? window : global);