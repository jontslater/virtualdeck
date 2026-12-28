/**
 * Trivia API base URL for renderer only (VTuber builds discover 3010; default release uses 3003).
 */
(function (global) {
  const LEGACY_TRIVIA_BASE = 'http://localhost:3003';
  let discoverPromise = null;
  let discoverStartedAt = 0;

  function vtuberEnabled() {
    return global.__VD_RAVEN_VTUBER_GAMES__ === true;
  }

  function discoveryCandidates() {
    const lib = global.__ravenGamesLib;
    let stored = null;
    try {
      stored = global.localStorage && global.localStorage.getItem('TRIVIA_API_BASE_URL');
    } catch (e) {
      stored = null;
    }
    if (lib && lib.triviaDiscoveryCandidates) {
      return lib.triviaDiscoveryCandidates(stored);
    }
    return ['http://localhost:3010', 'http://localhost:3020'];
  }

  function defaultVtuberBase() {
    const lib = global.__ravenGamesLib;
    return lib && lib.defaultTriviaApiBase ? lib.defaultTriviaApiBase() : 'http://localhost:3010';
  }

  async function discoverVtuberTriviaApiBase() {
    const now = Date.now();
    if (discoverPromise && now - discoverStartedAt < 8000) {
      return discoverPromise;
    }
    discoverStartedAt = now;
    discoverPromise = (async () => {
      const candidates = discoveryCandidates();
      for (const base of candidates) {
        try {
          const controller = new AbortController();
          const t = setTimeout(() => controller.abort(), 1200);
          const res = await fetch(`${base}/api/trivia/status`, { signal: controller.signal });
          clearTimeout(t);
          if (res && (res.ok || res.status === 405)) {
            try {
              global.localStorage.setItem('TRIVIA_API_BASE_URL', base);
            } catch (e) {
              // ignore
            }
            return base;
          }
        } catch (e) {
          // try next candidate
        }
      }
      discoverPromise = null;
      return defaultVtuberBase();
    })();
    return discoverPromise;
  }

  global.vdRavenGamesGetTriviaApiBase = async function vdRavenGamesGetTriviaApiBase() {
    if (!vtuberEnabled()) return LEGACY_TRIVIA_BASE;
    return discoverVtuberTriviaApiBase();
  };
})(typeof window !== 'undefined' ? window : global);