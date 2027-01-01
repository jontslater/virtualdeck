'use strict';

const { createGameShell } = require('./base');
const { normalizeAnswer } = require('../guess-stream');

function createThisOrThatGame(deps = {}) {
  const shell = createGameShell({ id: 'this-or-that', label: 'This or That' }, deps);

  function pick(opts = {}) {
    if (opts.a && opts.b) return { a: opts.a, b: opts.b };
    const bank = deps.getBank?.() || [{ a: 'Tea', b: 'Coffee' }];
    return bank[Math.floor(Math.random() * bank.length)];
  }

  function start(opts = {}) {
    const pair = pick(opts);
    const a = String(pair.a); const b = String(pair.b);
    shell.setState({
      status: 'warning', roundId: shell.state.roundId + 1,
      answer: null, answers: [], prompt: `${a} or ${b}?`, publicPrompt: `${a} or ${b}?`,
      overlay: { kind: 'this-or-that', a, b, totals: { a: 0, b: 0 }, byPlatform: {} },
      _pair: { a, b, na: normalizeAnswer(a), nb: normalizeAnswer(b) },
      results: null, error: null,
    });
    shell.collector.start({
      isCorrect: () => false, // voting game — everyone who votes participates
      accept: (g) => {
        const t = normalizeAnswer(g.normalized || g.text);
        // Accept raw votes (1/2/words) and remapped sides (a/b) from handleGuess.
        return t === '1' || t === '2' || t === 'a' || t === 'b' || t === shell.state._pair.na || t === shell.state._pair.nb;
      },
    });
    return { success: true, state: shell.getPublicState() };
  }

  function resolveSide(guess) {
    const pair = shell.state._pair;
    if (!pair) return null;
    const t = normalizeAnswer(guess.normalized || guess.text);
    if (t === '1' || t === 'a' || t === pair.na) return 'a';
    if (t === '2' || t === 'b' || t === pair.nb) return 'b';
    return null;
  }

  function handleGuess(guess) {
    const side = resolveSide(guess);
    if (!side) return { accepted: false, reason: 'not-option' };
    const res = shell.collector.ingest({ ...guess, normalized: side }, { markCorrect: true });
    if (res.accepted) {
      const entries = shell.collector.getState().entries;
      const totals = { a: 0, b: 0 };
      const byPlatform = {};
      for (const e of entries) {
        totals[e.normalized] = (totals[e.normalized] || 0) + 1;
        byPlatform[e.platform] = byPlatform[e.platform] || { a: 0, b: 0 };
        byPlatform[e.platform][e.normalized] += 1;
      }
      shell.setState({ overlay: { ...shell.state.overlay, totals, byPlatform } });
      shell.publish({ action: 'vote' });
    }
    return res;
  }

  function reveal() {
    // Participation points
    for (const e of shell.collector.getState().entries || []) {
      deps.leaderboard?.recordPoints({ platform: e.platform, user: e.user, displayName: e.displayName, points: 5, gameId: 'this-or-that' });
    }
    shell.collector.reveal();
    shell.setState({ status: 'revealed', results: { overlay: shell.state.overlay } });
    shell.publish({ action: 'reveal' });
    return { success: true, state: shell.getPublicState() };
  }

  function end() {
    shell.collector.end();
    shell.setState({ status: 'idle', overlay: {}, _pair: null, results: null });
    return { success: true, state: shell.publish({ action: 'end' }) };
  }
  function skip(opts) { end(); return start(opts); }

  function getTestHints() {
    const o = shell.state.overlay || {};
    if (!o.a) return null;
    return { type: 'options', options: ['1', '2', o.a, o.b] };
  }
  return { id: 'this-or-that', start, skip, reveal, end, handleGuess, getTestHints, getState: () => shell.getPublicState(), on: shell.on, off: shell.off };
}

module.exports = { createThisOrThatGame };
