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

  let triviaBasePromise = null;
  function getTriviaBase() {
    if (!triviaBasePromise) {
      if (lib && lib.discoverTriviaApiBase) {
        triviaBasePromise = lib.discoverTriviaApiBase(global.fetch.bind(global), { storage: global.localStorage });
      } else {
        triviaBasePromise = Promise.resolve('http://localhost:3010');
      }
    }
    return triviaBasePromise;
  }

  global.vdRavenGamesGetTriviaApiBase = getTriviaBase;

  function formatConflict(body) {
    return lib ? lib.formatGameConflictMessage(body) : (body && body.error) || 'Another Raven game is already running.';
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
      dndPanel.style.display = 'block';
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

  async function probeRavenController() {
    const conn = $('raven-games-connection');
    const base =
      (global.localStorage && global.localStorage.getItem('AI_STATUS_API_BASE_URL')) || 'http://localhost:3004';
    const url = `${String(base).replace(/\/+$/, '')}/api/ai/status`;
    try {
      const controller = new AbortController();
      const abortTimer = setTimeout(() => controller.abort(), 2000);
      const r = await fetch(url, { signal: controller.signal });
      clearTimeout(abortTimer);
      if (r.ok) {
        if (conn) {
          conn.textContent = 'Raven controller is responding.';
          conn.classList.remove('raven-games-panel__connection--error');
        }
        return true;
      }
    } catch (e) {
      // fall through
    }
    if (conn) {
      conn.textContent =
        'Raven is not responding on the controller API. Start Raven from the Raven menu, then try again.';
      conn.classList.add('raven-games-panel__connection--error');
    }
    return false;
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
    const wg = sanitized && sanitized.wordGame ? sanitized.wordGame : {};
    const status = wg.status || 'idle';

    statusEl.textContent =
      status === 'idle'
        ? 'No round running.'
        : status === 'preparing'
          ? 'Preparing round…'
          : status === 'active'
            ? `Round active · ${wg.guessCount || 0} guesses`
            : wg.winner
              ? `Revealed · winner: ${wg.winner.displayName || wg.winner.user || '?'}`
              : 'Round ended';

    const remaining = wg.remainingSec != null ? wg.remainingSec : wg.durationSec;
    timerEl.textContent =
      status === 'active' || status === 'preparing'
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
    const active = status === 'active' || status === 'preparing';
    if (startBtn) startBtn.disabled = active;
    if (stopBtn) stopBtn.disabled = !active;
  }

  async function pollGamesStatus() {
    const panel = $('raven-games-panel');
    if (!panel || panel.classList.contains('hidden')) return false;

    await probeRavenController();

    let activeGame = null;
    let lockMessage = null;

    try {
      const wgRes = await fetch(`${wordGuessBase()}/api/word-guess/status`, { cache: 'no-store' });
      if (wgRes.ok) {
        const wgData = await wgRes.json();
        renderWordGuessStatus(wgData);
        const st = wgData && wgData.wordGame && wgData.wordGame.status;
        if (st === 'active' || st === 'preparing') activeGame = 'Word Guess';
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
        if (dData && dData.enabled) activeGame = activeGame || 'D&D';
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

  async function startWordGuess() {
    const durationInput = $('raven-games-word-guess-duration');
    const autoLoopInput = $('raven-games-word-guess-autoloop');
    const roundDurationSec = durationInput ? parseInt(durationInput.value, 10) : 180;
    const autoLoop = autoLoopInput ? !!autoLoopInput.checked : false;
    const startBtn = $('raven-games-word-guess-start');
    if (startBtn) {
      startBtn.disabled = true;
      startBtn.textContent = 'Starting…';
    }
    try {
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
        startBtn.disabled = false;
        startBtn.textContent = 'Start round';
      }
      pollGamesStatus();
    }
  }

  async function stopWordGuess() {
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
    if (!enabled()) return;

    document.documentElement.classList.add('vd-raven-vtuber-games');
    const menuItem = $('menu-look-raven-games');
    if (menuItem) menuItem.classList.remove('hidden');
    mountExistingPanels();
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