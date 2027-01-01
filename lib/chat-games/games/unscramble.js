'use strict';

const { createGameShell } = require('./base');
const { normalizeAnswer } = require('../guess-stream');

function anagramsOf(word, bank) {
  const key = [...String(word).toLowerCase()].sort().join('');
  const out = new Set([String(word).toLowerCase()]);
  for (const item of bank || []) {
    const w = String(item.word || item).toLowerCase();
    if ([...w].sort().join('') === key) out.add(w);
  }
  return [...out];
}

function createUnscrambleGame(deps = {}) {
  const shell = createGameShell({ id: 'unscramble', label: 'Unscramble' }, deps);
  let puzzle = null;
  let hintTimers = [];

  function clearHints() {
    for (const t of hintTimers) clearTimeout(t);
    hintTimers = [];
  }

  function pickPuzzle(opts = {}) {
    const bank = deps.getBank?.() || [];
    if (opts.word) {
      return { word: String(opts.word).toLowerCase(), category: opts.category || 'custom' };
    }
    if (!bank.length) return { word: 'blanket', category: 'home' };
    return bank[Math.floor(Math.random() * bank.length)];
  }

  function start(opts = {}) {
    clearHints();
    puzzle = pickPuzzle(opts);
    const answers = anagramsOf(puzzle.word, deps.getBank?.());
    const jumble = shell.scrambleWord(puzzle.word);
    shell.setState({
      status: 'warning',
      roundId: shell.state.roundId + 1,
      answer: puzzle.word,
      answers,
      prompt: jumble,
      publicPrompt: jumble,
      hint: null,
      overlay: { jumble, category: null, firstLetter: null, kind: 'unscramble' },
      results: null,
      error: null,
    });
    shell.collector.start({
      isCorrect: (e) => answers.includes(normalizeAnswer(e.normalized || e.text)),
    });
    const half = (shell.collector.getState().roundMs || 90000) / 2;
    hintTimers.push(setTimeout(() => {
      shell.setState({
        hint: `Category: ${puzzle.category}`,
        overlay: { ...shell.state.overlay, category: puzzle.category },
      });
      shell.publish({ action: 'hint-category' });
    }, half));
    hintTimers.push(setTimeout(() => {
      const fl = puzzle.word[0].toUpperCase();
      shell.setState({
        hint: `Category: ${puzzle.category} · Starts with ${fl}`,
        overlay: { ...shell.state.overlay, category: puzzle.category, firstLetter: fl },
      });
      shell.publish({ action: 'hint-letter' });
    }, half + half / 2));
    return { success: true, state: shell.getPublicState() };
  }

  function handleGuess(guess) {
    return shell.collector.ingest(guess);
  }

  function reveal() {
    clearHints();
    shell.revealInternal();
    return { success: true, state: shell.getPublicState() };
  }

  function end() {
    clearHints();
    shell.collector.end();
    shell.setState({ status: 'idle', overlay: {}, answer: null, answers: [], hint: null, results: null });
    return { success: true, state: shell.publish({ action: 'end' }) };
  }

  function skip(opts) {
    end();
    return start(opts);
  }

  function getTestHints() {
    if (!puzzle) return null;
    return { type: 'answers', answers: shell.state.answers || [puzzle.word] };
  }

  return {
    id: 'unscramble',
    start, skip, reveal, end, handleGuess, getTestHints,
    getState: () => shell.getPublicState(),
    on: shell.on, off: shell.off,
  };
}

module.exports = { createUnscrambleGame, anagramsOf };
