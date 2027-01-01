'use strict';

const { createGameShell } = require('./base');
const { normalizeAnswer } = require('../guess-stream');

function createEmojiRiddlesGame(deps = {}) {
  const shell = createGameShell({ id: 'emoji-riddles', label: 'Emoji Riddles' }, deps);

  function pick(opts = {}) {
    if (opts.emojis && opts.answer) {
      return {
        emojis: String(opts.emojis),
        answer: String(opts.answer).toLowerCase(),
        answers: [String(opts.answer).toLowerCase(), ...((opts.answers || []).map((a) => String(a).toLowerCase()))],
      };
    }
    const bank = deps.getBank?.() || [];
    const item = bank[Math.floor(Math.random() * Math.max(1, bank.length))] || {
      emojis: '🌧️ mixed🐈', answer: 'raining cats and dogs', answers: ['raining cats and dogs'],
    };
    const answers = new Set([normalizeAnswer(item.answer), ...(item.answers || []).map(normalizeAnswer)]);
    return { emojis: item.emojis, answer: item.answer, answers: [...answers].filter(Boolean) };
  }

  function start(opts = {}) {
    const puzzle = pick(opts);
    shell.setState({
      status: 'warning',
      roundId: shell.state.roundId + 1,
      answer: puzzle.answer,
      answers: puzzle.answers,
      prompt: puzzle.emojis,
      publicPrompt: puzzle.emojis,
      overlay: { emojis: puzzle.emojis, kind: 'emoji-riddles' },
      results: null,
      error: null,
    });
    shell.collector.start({
      // Keep emoji / multiword using original + normalized forms.
      isCorrect: (e) => {
        const forms = [normalizeAnswer(e.normalized), normalizeAnswer(e.original || e.text), normalizeAnswer(e.text)];
        return forms.some((f) => puzzle.answers.includes(f));
      },
    });
    return { success: true, state: shell.getPublicState() };
  }

  function handleGuess(guess) {
    return shell.collector.ingest(guess);
  }

  function reveal() { shell.revealInternal(); return { success: true, state: shell.getPublicState() }; }
  function end() {
    shell.collector.end();
    shell.setState({ status: 'idle', overlay: {}, answer: null, answers: [], results: null });
    return { success: true, state: shell.publish({ action: 'end' }) };
  }
  function skip(opts) { end(); return start(opts); }

  function getTestHints() {
    const a = shell.state.answers || [];
    return a.length ? { type: 'answers', answers: a } : null;
  }
  return { id: 'emoji-riddles', start, skip, reveal, end, handleGuess, getTestHints, getState: () => shell.getPublicState(), on: shell.on, off: shell.off };
}

module.exports = { createEmojiRiddlesGame };
