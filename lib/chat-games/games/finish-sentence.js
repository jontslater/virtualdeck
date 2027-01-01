'use strict';

const { createGameShell } = require('./base');
const { normalizeAnswer } = require('../guess-stream');
const { censorProfanity, containsProfanity } = require('../profanity');

function createFinishSentenceGame(deps = {}) {
  // Free mode needs Vee to pick favorites before scoring; blank auto-reveals on close.
  const shell = createGameShell(
    { id: 'finish-sentence', label: 'Finish the Sentence' },
    { ...deps, autoRevealOnClose: false },
  );
  let mode = 'blank'; // blank | free
  let favorites = [];

  shell.collector.on('update', (snap) => {
    if (snap.action !== 'closed') return;
    if (mode === 'blank' && shell.state.status !== 'revealed') {
      shell.revealInternal();
    } else if (mode === 'free' && shell.state.status !== 'revealed') {
      shell.setState({ status: 'closed' });
      shell.publish({ action: 'closed' });
    }
  });

  function start(opts = {}) {
    mode = opts.mode === 'free' ? 'free' : 'blank';
    favorites = [];
    let prompt;
    let answer;
    let answers;
    if (mode === 'free') {
      const bank = deps.getFreePrompts?.() || [];
      prompt =
        opts.prompt ||
        bank[Math.floor(Math.random() * Math.max(1, bank.length))] ||
        'The coziest thing on a rainy day is ____';
      answer = null;
      answers = [];
    } else {
      const bank = deps.getBank?.() || [];
      const item = opts.prompt
        ? { prompt: opts.prompt, answer: opts.answer, answers: opts.answers || [] }
        : bank[Math.floor(Math.random() * Math.max(1, bank.length))] || {
            prompt: 'A stitch in time saves ____',
            answer: 'nine',
            answers: ['nine'],
          };
      prompt = item.prompt;
      answer = item.answer;
      answers = [
        ...new Set(
          [normalizeAnswer(item.answer), ...(item.answers || []).map(normalizeAnswer)].filter(Boolean),
        ),
      ];
    }
    shell.setState({
      status: 'warning',
      roundId: shell.state.roundId + 1,
      answer,
      answers,
      prompt,
      publicPrompt: prompt,
      overlay: { kind: 'finish-sentence', mode, prompt, favorites: [] },
      results: null,
      error: null,
      _mode: mode,
    });
    shell.collector.start({
      accept: (g) => !containsProfanity(g.original || g.text),
      isCorrect:
        mode === 'free'
          ? () => false
          : (e) => answers.includes(normalizeAnswer(e.normalized || e.text)),
    });
    return { success: true, state: shell.getPublicState() };
  }

  function handleGuess(guess) {
    const text = guess.original || guess.text;
    if (containsProfanity(text)) return { accepted: false, reason: 'profanity' };
    const clean = { ...guess, text: censorProfanity(text), original: censorProfanity(text) };
    return shell.collector.ingest(clean);
  }

  function setFavorites(idsOrTexts = []) {
    const entries = shell.collector.getState().entries || [];
    favorites = [];
    for (const sel of idsOrTexts) {
      const hit = entries.find(
        (e) => e.userKey === sel || e.normalized === normalizeAnswer(sel) || e.text === sel,
      );
      if (hit && !favorites.some((f) => f.userKey === hit.userKey)) favorites.push(hit);
    }
    for (const e of entries) {
      e.correct = favorites.some((f) => f.userKey === e.userKey);
    }
    shell.setState({ overlay: { ...shell.state.overlay, favorites } });
    return { success: true, favorites, state: shell.getPublicState() };
  }

  function reveal() {
    if (mode === 'free') {
      const favKeys = new Set(favorites.map((f) => f.userKey));
      for (const e of shell.collector.getState().entries || []) {
        e.correct = favKeys.has(e.userKey);
      }
    }
    shell.revealInternal();
    return { success: true, state: shell.getPublicState() };
  }

  function end() {
    shell.collector.end();
    favorites = [];
    shell.setState({ status: 'idle', overlay: {}, answer: null, answers: [], results: null, _mode: null });
    return { success: true, state: shell.publish({ action: 'end' }) };
  }

  function skip(opts) {
    end();
    return start(opts);
  }

  function getTestHints() {
    if (mode === 'free') return { type: 'answers', answers: ['cozy blanket', 'hot cocoa', 'rainy day'] };
    const a = shell.state.answers || [];
    return a.length ? { type: 'answers', answers: a } : null;
  }
  return {
    id: 'finish-sentence',
    start,
    skip,
    reveal,
    end,
    handleGuess,
    setFavorites,
    getTestHints,
    getState: () => shell.getPublicState(),
    on: shell.on,
    off: shell.off,
  };
}

module.exports = { createFinishSentenceGame };
