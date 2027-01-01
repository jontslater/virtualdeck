
'use strict';

const { createGameShell, shuffle } = require('./base');
const { normalizeAnswer } = require('../guess-stream');

function createTriviaGame(deps = {}) {
  const shell = createGameShell({ id: 'trivia', label: 'Cozy Trivia' }, deps);

  function pick(opts = {}) {
    if (opts.question && opts.choices) {
      return { question: opts.question, choices: opts.choices, correctIndex: opts.correctIndex || 0 };
    }
    const bank = deps.getBank?.() || [];
    return bank[Math.floor(Math.random() * Math.max(1, bank.length))] || {
      question: 'How many legs does a spider usually have?',
      choices: ['6', '8', '4', '10'],
      correctIndex: 1,
    };
  }

  function start(opts = {}) {
    const item = pick(opts);
    const choices = item.choices.slice();
    // Keep correct answer text even if we shuffle display order
    const correctText = choices[item.correctIndex];
    const order = shuffle(choices.map((c, i) => ({ c, i })));
    const display = order.map((o) => o.c);
    const correctIndex = display.indexOf(correctText);
    const answers = new Set([normalizeAnswer(correctText), String(correctIndex + 1)]);
    shell.setState({
      status: 'warning', roundId: shell.state.roundId + 1,
      answer: correctText, answers: [...answers],
      prompt: item.question, publicPrompt: item.question,
      overlay: { kind: 'trivia', question: item.question, choices: display },
      _correctIndex: correctIndex,
      results: null, error: null,
    });
    shell.collector.start({
      isCorrect: (e) => {
        const t = normalizeAnswer(e.normalized || e.text);
        return answers.has(t) || t === normalizeAnswer(display[correctIndex]);
      },
    });
    return { success: true, state: shell.getPublicState() };
  }

  function handleGuess(guess) { return shell.collector.ingest(guess); }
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
  return { id: 'trivia', start, skip, reveal, end, handleGuess, getTestHints, getState: () => shell.getPublicState(), on: shell.on, off: shell.off };
}

module.exports = { createTriviaGame };
