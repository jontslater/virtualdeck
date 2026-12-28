/**
 * Raven VTuber games (D&D, trivia, Word Guess) — ports, discovery, status helpers.
 */

const fs = require('fs');
const path = require('path');

const DEFAULT_DND_PORT = 3007;
const DEFAULT_TRIVIA_PORT = 3010;
const DEFAULT_WORD_GUESS_PORT = 3011;

const TRIVIA_LEGACY_PORT = 3003;

function truthyEnv(value) {
  const v = String(value || '').trim().toLowerCase();
  return v === '1' || v === 'true' || v === 'yes' || v === 'on';
}

function loadPackagedFeatures(repoRoot) {
  const featuresPath = path.join(repoRoot || path.join(__dirname, '..'), 'lib', 'raven-vtuber', 'packaged-features.json');
  try {
    if (fs.existsSync(featuresPath)) {
      return JSON.parse(fs.readFileSync(featuresPath, 'utf8'));
    }
  } catch (err) {
    // ignore
  }
  return { ravenVtuberGames: false };
}

function isRavenVtuberGamesEnabled(opts = {}) {
  if (truthyEnv(opts.env && opts.env.VD_RAVEN_VTUBER_GAMES)) return true;
  const packaged =
    opts.packagedFeatures && typeof opts.packagedFeatures === 'object'
      ? opts.packagedFeatures
      : loadPackagedFeatures(opts.repoRoot);
  if (packaged.ravenVtuberGames === true) return true;
  return false;
}

/** Default Look-menu visibility when the VTuber flag is on (hidden until user enables). */
function ravenGamesPanelDefaultVisible(vtuberFlagEnabled) {
  return vtuberFlagEnabled ? false : false;
}

function shouldShowRavenGamesPanel(vtuberFlagEnabled, prefValue) {
  if (!vtuberFlagEnabled) return false;
  if (prefValue === true) return true;
  if (prefValue === false) return false;
  return ravenGamesPanelDefaultVisible(true);
}

function isDndModeActiveFromStatus(body) {
  if (!body || typeof body !== 'object') return false;
  if (body.dndModeActive === true) return true;
  if (body.isDndMode === true) return true;
  return false;
}

function isWordGuessSessionActive(statusPayload) {
  return !!(statusPayload && statusPayload.active === true);
}

function wordGuessRoundBusy(statusPayload) {
  const wg = statusPayload && statusPayload.wordGame;
  if (!wg || typeof wg !== 'object') return false;
  return wg.status === 'active' || wg.status === 'preparing';
}

function wordGuessRoundEnded(statusPayload) {
  const wg = statusPayload && statusPayload.wordGame;
  if (!wg || typeof wg !== 'object') return true;
  return wg.status === 'idle' || wg.status === 'revealed';
}

function gameApiBase(port) {
  return `http://localhost:${port}`;
}

function defaultDndApiBase() {
  return gameApiBase(DEFAULT_DND_PORT);
}

function defaultTriviaApiBase() {
  return gameApiBase(DEFAULT_TRIVIA_PORT);
}

function defaultWordGuessApiBase() {
  return gameApiBase(DEFAULT_WORD_GUESS_PORT);
}

function triviaDiscoveryCandidates(storedBase) {
  const candidates = [];
  if (storedBase) {
    candidates.push(String(storedBase).replace(/\/+$/, ''));
  }
  [DEFAULT_TRIVIA_PORT, DEFAULT_TRIVIA_PORT + 10].forEach((port) => {
    const base = gameApiBase(port);
    if (!candidates.includes(base)) candidates.push(base);
  });
  const legacy = gameApiBase(TRIVIA_LEGACY_PORT);
  if (!candidates.includes(legacy)) candidates.push(legacy);
  return candidates;
}

/**
 * Probe /api/trivia/status until a host answers.
 */
async function discoverTriviaApiBase(fetchFn, options = {}) {
  const storage = options.storage || null;
  let stored = null;
  if (storage && typeof storage.getItem === 'function') {
    try {
      stored = storage.getItem('TRIVIA_API_BASE_URL');
    } catch (e) {
      stored = null;
    }
  }
  const timeoutMs = options.timeoutMs || 1200;
  const candidates = triviaDiscoveryCandidates(stored);

  for (const base of candidates) {
    try {
      const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
      const t = controller && setTimeout(() => controller.abort(), timeoutMs);
      const res = await fetchFn(`${base}/api/trivia/status`, controller ? { signal: controller.signal } : {});
      if (t) clearTimeout(t);
      if (res && (res.ok || res.status === 405)) {
        if (storage && typeof storage.setItem === 'function') {
          try {
            storage.setItem('TRIVIA_API_BASE_URL', base);
          } catch (e) {
            // ignore
          }
        }
        return base;
      }
    } catch (e) {
      // try next
    }
  }
  return defaultTriviaApiBase();
}

function formatGameConflictMessage(body, fallback) {
  if (!body || typeof body !== 'object') return fallback || 'Another Raven game is already running.';
  const err = body.error || body.message;
  if (typeof err === 'string' && err.trim()) return err.trim();
  return fallback || 'Another Raven game is already running.';
}

function parseApiErrorBody(text) {
  try {
    return JSON.parse(text);
  } catch (e) {
    return { error: text || 'Request failed' };
  }
}

/** Strip secret word from Word Guess status unless the round was revealed. */
function publicWordGuessStatus(statusPayload) {
  if (!statusPayload || typeof statusPayload !== 'object') return statusPayload;
  const wg = statusPayload.wordGame;
  if (!wg || typeof wg !== 'object') return statusPayload;
  const out = {
    ...statusPayload,
    wordGame: { ...wg, topGuesses: Array.isArray(wg.topGuesses) ? [...wg.topGuesses] : [] },
  };
  if (wg.status !== 'revealed') {
    out.wordGame.secretRevealed = null;
  }
  return out;
}

function formatWordGuessTimer(remainingSec) {
  const n = Math.max(0, Math.round(Number(remainingSec) || 0));
  const m = Math.floor(n / 60);
  const s = n % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

function overlayUrlsForGame(game, baseUrl) {
  const base = String(baseUrl || '').replace(/\/+$/, '');
  if (game === 'dnd') return { party: `${base}/overlay/party` };
  if (game === 'trivia') return { trivia: `${base}/overlay/trivia` };
  if (game === 'wordGuess') {
    return {
      game: `${base}/overlay/word-guess`,
      leaderboard: `${base}/overlay/word-guess-leaderboard`,
    };
  }
  return {};
}

module.exports = {
  DEFAULT_DND_PORT,
  DEFAULT_TRIVIA_PORT,
  DEFAULT_WORD_GUESS_PORT,
  TRIVIA_LEGACY_PORT,
  loadPackagedFeatures,
  isRavenVtuberGamesEnabled,
  ravenGamesPanelDefaultVisible,
  shouldShowRavenGamesPanel,
  isDndModeActiveFromStatus,
  isWordGuessSessionActive,
  wordGuessRoundBusy,
  wordGuessRoundEnded,
  gameApiBase,
  defaultDndApiBase,
  defaultTriviaApiBase,
  defaultWordGuessApiBase,
  triviaDiscoveryCandidates,
  discoverTriviaApiBase,
  formatGameConflictMessage,
  parseApiErrorBody,
  publicWordGuessStatus,
  formatWordGuessTimer,
  overlayUrlsForGame,
};