
'use strict';

const { createGameShell } = require('./base');
const { normalizeAnswer } = require('../guess-stream');

function createCallItGame(deps = {}) {
  const shell = createGameShell({ id: 'call-it', label: 'Call It!' }, { ...deps, autoRevealOnClose: false });
  let locked = false;
  let correctOutcome = null;

  function start(opts = {}) {
    locked = false;
    correctOutcome = null;
    const outcomes = (opts.outcomes || ['Yes', 'No']).slice(0, 3).map(String);
    if (outcomes.length < 2) return { success: false, error: 'Need 2–3 outcomes' };
    shell.setState({
      status: 'warning', roundId: shell.state.roundId + 1,
      answer: null, answers: outcomes.map(normalizeAnswer),
      prompt: opts.prompt || 'Call it!', publicPrompt: opts.prompt || 'Call it!',
      overlay: { kind: 'call-it', prompt: opts.prompt || 'Call it!', outcomes, totals: outcomes.map(() => 0), locked: false },
      _outcomes: outcomes,
      results: null, error: null,
    });
    shell.collector.start({
      accept: (g) => {
        const t = normalizeAnswer(g.normalized || g.text);
        // 1/2/3 from chat, or remapped 0/1/2 indices from handleGuess, or outcome words.
        if (/^[012]$/.test(t) && Number(t) < outcomes.length) return true;
        if (/^[123]$/.test(t)) return Number(t) <= outcomes.length;
        return outcomes.some((o) => normalizeAnswer(o) === t);
      },
      isCorrect: () => false,
    });
    return { success: true, state: shell.getPublicState() };
  }

  function resolveOutcomeIndex(guess) {
    const outcomes = shell.state._outcomes || [];
    const t = normalizeAnswer(guess.normalized || guess.text);
    if (/^[012]$/.test(t) && Number(t) < outcomes.length) return Number(t);
    if (/^[123]$/.test(t)) {
      const idx = Number(t) - 1;
      return idx >= 0 && idx < outcomes.length ? idx : -1;
    }
    return outcomes.findIndex((o) => normalizeAnswer(o) === t);
  }

  function handleGuess(guess) {
    if (locked) return { accepted: false, reason: 'locked' };
    const outcomes = shell.state._outcomes || [];
    const idx = resolveOutcomeIndex(guess);
    if (idx < 0 || idx >= outcomes.length) return { accepted: false, reason: 'not-option' };
    const res = shell.collector.ingest({ ...guess, normalized: String(idx) }, { markCorrect: true });
    if (res.accepted) {
      const totals = outcomes.map(() => 0);
      for (const e of shell.collector.getState().entries || []) totals[Number(e.normalized)] += 1;
      shell.setState({ overlay: { ...shell.state.overlay, totals } });
      shell.publish({ action: 'vote' });
    }
    return res;
  }

  function lock() {
    locked = true;
    shell.collector.reveal(); // stop accepting via phase — actually end open window
    // Force closed
    shell.setState({ overlay: { ...shell.state.overlay, locked: true }, status: 'closed' });
    shell.publish({ action: 'lock' });
    return { success: true, state: shell.getPublicState() };
  }

  function markCorrect(outcomeIndexOrText) {
    const outcomes = shell.state._outcomes || [];
    let idx = typeof outcomeIndexOrText === 'number' ? outcomeIndexOrText
      : outcomes.findIndex((o) => normalizeAnswer(o) === normalizeAnswer(outcomeIndexOrText));
    if (idx < 0) idx = Number(outcomeIndexOrText) - 1;
    if (idx < 0 || idx >= outcomes.length) return { success: false, error: 'Unknown outcome' };
    correctOutcome = idx;
    for (const e of shell.collector.getState().entries || []) {
      if (Number(e.normalized) === idx) {
        deps.leaderboard?.recordPoints({
          platform: e.platform, user: e.user, displayName: e.displayName,
          points: 10, gameId: 'call-it',
        });
      }
    }
    shell.setState({
      status: 'revealed',
      answer: outcomes[idx],
      results: { correctIndex: idx, outcome: outcomes[idx] },
      overlay: { ...shell.state.overlay, correctIndex: idx, locked: true },
    });
    shell.publish({ action: 'resolve' });
    return { success: true, state: shell.getPublicState() };
  }

  function reveal() { return lock(); }
  function end() {
    locked = false; correctOutcome = null;
    shell.collector.end();
    shell.setState({ status: 'idle', overlay: {}, _outcomes: null, results: null });
    return { success: true, state: shell.publish({ action: 'end' }) };
  }
  function skip(opts) { end(); return start(opts); }

  function getTestHints() {
    const outcomes = shell.state._outcomes || [];
    const opts = outcomes.flatMap((o, i) => [String(i + 1), o]);
    return opts.length ? { type: 'options', options: opts } : null;
  }
  return { id: 'call-it', start, skip, reveal, end, handleGuess, lock, markCorrect, getTestHints, getState: () => shell.getPublicState(), on: shell.on, off: shell.off };
}

module.exports = { createCallItGame };
