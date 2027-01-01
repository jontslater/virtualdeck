'use strict';

const { createGame, quizDef, createDeck, shuffle, scrambleWord, matchKey, optionIndex, player, tally } = require('./base');
const { normalizeAnswer } = require('../guess-stream');
const { safeFreeText, containsProfanity } = require('../profanity');

const letters = (w) => [...String(w).toLowerCase()].sort().join('');
const str = (v, max = 80) => String(v == null ? '' : v).trim().slice(0, max);

function anagramsOf(word, dictionary) {
  const w = String(word).toLowerCase();
  const key = letters(w);
  const out = new Set([w]);
  for (const item of dictionary || []) {
    const o = String(item.word || item).toLowerCase();
    if (o.length === w.length && letters(o) === key && !containsProfanity(o)) out.add(o);
  }
  return [...out];
}

function createUnscrambleGame(deps) {
  const c = deps.content;
  const next = createDeck(() => c.UNSCRAMBLE_WORDS);
  return createGame('unscramble', quizDef(
    (o) => {
      const item = o.word ? { word: str(o.word).toLowerCase(), category: o.category || 'custom' } : next();
      return {
        answer: item.word,
        answers: anagramsOf(item.word, [...c.UNSCRAMBLE_WORDS, ...c.WORDLE_ANSWERS, ...(c.COMMON_WORDS || []), ...Object.values(c.WORD_CHAIN_CATEGORIES).flat()]),
        category: item.category,
        jumble: scrambleWord(item.word),
        hintLevel: 0,
      };
    },
    (r) => ({
      jumble: r.jumble,
      category: r.hintLevel >= 1 ? r.category : null,
      firstLetter: r.hintLevel >= 2 ? r.answer[0].toUpperCase() : null,
    }),
    {
      tick: (r, ctx) => {
        const e = ctx.collector.getState().elapsed;
        r.hintLevel = e >= 0.75 ? 2 : e >= 0.5 ? 1 : 0;
      },
    },
  ), deps);
}

function createEmojiRiddlesGame(deps) {
  const next = createDeck(() => deps.content.EMOJI_RIDDLES);
  return createGame('emoji-riddles', quizDef(
    (o) => {
      if (o.emojis || o.answer) {
        if (!str(o.emojis) || !matchKey(o.answer)) return { error: 'Enter both the emojis and the answer.' };
        const [answer, ...more] = String(o.answer).split(/[,/]/).map((s) => str(s)).filter(Boolean);
        return { emojis: str(o.emojis, 40), answer, answers: [...more, ...(o.answers || [])] };
      }
      return { ...next() };
    },
    (r) => ({ emojis: r.emojis, words: r.answer.trim().split(/\s+/).length }),
  ), deps);
}

function createFinishSentenceGame(deps) {
  const next = createDeck(() => deps.content.SENTENCES);
  const nextFree = createDeck(() => deps.content.FREE_PROMPTS);
  const quiz = quizDef(() => ({}), () => ({}));
  const FREE = ['a warm cup of cocoa', 'napping with my cat', 'fresh cookies', 'a blanket fort', 'rain on the window', 'fuzzy socks', 'a good book'];
  const fav = (r, ctx) => ctx.collector.getState().entries.filter((e) => r.favorites.has(e.userKey));
  return createGame('finish-sentence', {
    keep: (o) => ({ mode: o.mode }),
    setup: (o, ctx) => {
      if (o.mode === 'free') return { free: true, prompt: str(o.prompt) || nextFree(), favorites: new Set(), maxPerViewer: 1, showCorrect: false };
      const item = o.prompt && o.answer ? { prompt: o.prompt, answer: o.answer, answers: o.answers || [] } : next();
      return quizDef(() => ({ ...item }), () => ({})).setup(o, ctx);
    },
    guess: (r, g, ctx) => {
      if (!r.free) return quiz.guess(r, g, ctx);
      const text = safeFreeText(g.original || g.text);
      return text ? ctx.collector.ingest(g, { value: text }) : { accepted: false, reason: 'filtered' };
    },
    mask: (r, t) => !r.free && quiz.mask(r, t),
    onClose: (r) => (r.free ? 'hold' : null),
    actions: {
      'finish-favorites': (r, p, ctx) => {
        if (!r.free || r.status === 'revealed') return { success: false, error: 'Pick favorites before revealing.' };
        const keys = new Set(ctx.collector.getState().entries.map((e) => e.userKey));
        r.favorites = new Set((p.favorites || []).filter((k) => keys.has(k)).slice(0, 5));
        return { success: true };
      },
    },
    score: (r, ctx) => (r.free ? fav(r, ctx) : ctx.collector.getCorrectEntries()).map((e) => ({ ...player(e), points: ctx.points() })),
    outcome: (r, ctx) => (r.free ? { correctByPlatform: fav(r, ctx).reduce((m, e) => ({ ...m, [e.platform]: (m[e.platform] || 0) + 1 }), {}), noContest: true } : {}),
    panel: (r, ctx) => (r.free ? { responses: ctx.collector.getState().entries.slice(0, 60).map((e) => ({ id: e.userKey, text: e.value, name: e.displayName, platform: e.platform, picked: r.favorites.has(e.userKey) })) } : null),
    view: (r, done, ctx) => ({
      prompt: r.prompt,
      free: Boolean(r.free),
      favorites: r.free ? fav(r, ctx).map((e) => ({ text: e.value, name: e.displayName, platform: e.platform })) : [],
    }),
    hints: (r) => (r.free ? { options: FREE } : quiz.hints(r)),
  }, deps);
}

function createTriviaGame(deps) {
  const next = createDeck(() => deps.content.TRIVIA);
  return createGame('trivia', {
    maxPerViewer: 1,
    votes: true,
    setup: (o) => {
      const item = o.question && o.choices ? { question: o.question, choices: o.choices, correctIndex: o.correctIndex || 0 } : next();
      const answer = String(item.choices[item.correctIndex]);
      const choices = o.choices ? item.choices.map(String) : shuffle(item.choices.map(String));
      return { question: item.question, choices, answer, correct: choices.indexOf(answer) };
    },
    guess: (r, g, ctx) => {
      const i = optionIndex(r.choices, g);
      if (i < 0) return { accepted: false, reason: 'not-option' };
      return ctx.collector.ingest(g, { value: i, correct: i === r.correct });
    },
    // Mask every choice so a masked line doesn't give the answer away.
    mask: (r, t) => optionIndex(r.choices, { text: t.replace(/^!vote\s+/i, '') }) >= 0,
    view: (r, done, ctx) => ({
      question: r.question, choices: r.choices,
      correct: done ? r.correct : null,
      totals: done ? tally(ctx.collector.getState().entries, r.choices.length).totals : null,
    }),
    hints: (r) => ({ right: [String(r.correct + 1), r.answer], wrong: r.choices.map((_, i) => String(i + 1)).filter((n) => n !== String(r.correct + 1)) }),
  }, deps);
}

function createThisOrThatGame(deps) {
  const next = createDeck(() => deps.content.THIS_OR_THAT);
  return createGame('this-or-that', {
    maxPerViewer: 1,
    votes: true,
    setup: (o) => {
      const p = str(o.a) && str(o.b) ? { a: str(o.a, 30), b: str(o.b, 30) } : next();
      return { choices: [p.a, p.b], showCorrect: false };
    },
    guess: (r, g, ctx) => {
      const i = optionIndex(r.choices, g);
      return i < 0 ? { accepted: false, reason: 'not-option' } : ctx.collector.ingest(g, { value: i });
    },
    score: (r, ctx) => ctx.collector.getState().entries.map((e) => ({ ...player(e), points: Math.max(1, Math.round(ctx.points() / 5)) })),
    outcome: () => ({ noContest: true }),
    view: (r, done, ctx) => ({ choices: r.choices, ...tally(ctx.collector.getState().entries, 2) }),
    hints: (r) => ({ options: ['1', '2', r.choices[0], r.choices[1], '!vote 1'] }),
  }, deps);
}

function createCallItGame(deps) {
  return createGame('call-it', {
    maxPerViewer: 1,
    votes: true,
    keep: (o) => ({ prompt: o.prompt, outcomes: o.outcomes }),
    setup: (o) => {
      const choices = (Array.isArray(o.outcomes) ? o.outcomes : ['Yes', 'No']).map((x) => str(x, 30)).filter(Boolean);
      if (choices.length < 2 || choices.length > 3) return { error: 'Enter 2 or 3 outcomes.' };
      return { prompt: str(o.prompt) || 'What happens next?', choices, correct: null, showCorrect: false };
    },
    guess: (r, g, ctx) => {
      const i = optionIndex(r.choices, g);
      return i < 0 ? { accepted: false, reason: 'not-option' } : ctx.collector.ingest(g, { value: i });
    },
    onClose: () => 'hold',
    onReveal: (r, ctx) => {
      ctx.collector.closeEarly();
      return { success: false, error: 'Predictions are locked. Choose the outcome that happened.' };
    },
    actions: {
      'call-it-lock': (r, p, ctx) => { ctx.collector.closeEarly(); return { success: true }; },
      'call-it-mark': (r, p, ctx) => {
        if (r.status === 'revealed') return { success: false, error: 'This prediction is already settled.' };
        const i = Number.isInteger(p.outcome) ? p.outcome : optionIndex(r.choices, { text: String(p.outcome || '') });
        if (!(i >= 0 && i < r.choices.length)) return { success: false, error: 'Choose one of the outcomes.' };
        r.correct = i;
        r.answer = r.choices[i];
        ctx.collector.markCorrect((e) => e.value === i);
        ctx.finish();
        return { success: true };
      },
    },
    view: (r, done, ctx) => ({ prompt: r.prompt, choices: r.choices, correct: r.correct, ...tally(ctx.collector.getState().entries, r.choices.length) }),
    hints: (r) => ({ options: r.choices.map((_, i) => String(i + 1)) }),
  }, deps);
}

function singular(w) {
  if (w.length > 3 && w.endsWith('ie')) return `${w.slice(0, -2)}y`;
  if (w.length > 4 && w.endsWith('ies')) return `${w.slice(0, -3)}y`;
  if (w.length > 4 && /(ches|shes|sses|xes|oes)$/.test(w)) return w.slice(0, -2);
  if (w.length > 3 && w.endsWith('s') && !/(ss|us|is)$/.test(w)) return w.slice(0, -1);
  return w;
}

function clusterKey(text) {
  const words = normalizeAnswer(String(text || '').replace(/[-_/]/g, ' ')).split(' ').filter(Boolean);
  while (words.length > 1 && ['a', 'an', 'the', 'some', 'my'].includes(words[0])) words.shift();
  if (!words.length) return '';
  words[words.length - 1] = singular(words[words.length - 1]);
  return words.join('');
}

function oneEdit(a, b) {
  if (Math.min(a.length, b.length) < 6 || Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i += 1;
  if (a.length === b.length) return a.slice(i + 1) === b.slice(i + 1);
  return a.length > b.length ? a.slice(i + 1) === b.slice(i) : b.slice(i + 1) === a.slice(i);
}

function findCluster(clusters, key) {
  return clusters.find((c) => c.keys.has(key)) || clusters.find((c) => oneEdit(c.key, key));
}

function clusterAnswers(entries) {
  const counts = new Map();
  for (const e of entries) {
    const k = clusterKey(e.value || e.text);
    if (k) counts.set(k, [...(counts.get(k) || []), e]);
  }
  const clusters = [];
  for (const [key, list] of [...counts].sort((a, b) => b[1].length - a[1].length)) {
    const hit = findCluster(clusters, key);
    if (hit) { hit.keys.add(key); hit.members.push(...list); } else clusters.push({ key, keys: new Set([key]), answer: list[0].value || list[0].text, members: [...list] });
  }
  return clusters.map((c) => ({ ...c, count: c.members.length })).sort((a, b) => b.count - a.count);
}

function createChatFavoritesGame(deps) {
  const next = createDeck(() => deps.content.FAVORITES_PROMPTS);
  const build = (r, ctx) => {
    ctx.collector.reveal();
    r.board = clusterAnswers(ctx.collector.getState().entries).slice(0, 6).map((c, i) => ({ ...c, rank: i + 1, hit: false }));
  };
  const hold = (r, ctx) => { build(r, ctx); r.status = 'hold'; };
  return createGame('chat-favorites', {
    maxPerViewer: 1,
    setup: (o) => ({ prompt: str(o.prompt) || next(), board: null, misses: [], showCorrect: false }),
    guess: (r, g, ctx) => {
      const text = safeFreeText(g.original || g.text, 32);
      return text && clusterKey(text) ? ctx.collector.ingest(g, { value: text }) : { accepted: false, reason: 'filtered' };
    },
    mask: (r) => true,
    onClose: (r, ctx) => { build(r, ctx); return 'hold'; },
    onReveal: (r, ctx) => { if (!r.board) { hold(r, ctx); return { success: true }; } return null; },
    actions: {
      'favorites-build': (r, p, ctx) => { if (!r.board) hold(r, ctx); return { success: true }; },
      'favorites-vee-guesses': (r, p, ctx) => {
        if (r.status === 'revealed') return { success: false, error: 'The board is already revealed.' };
        if (!r.board) hold(r, ctx);
        for (const g of (p.guesses || []).map((x) => str(x, 32)).filter(Boolean)) {
          const slot = findCluster(r.board, clusterKey(g));
          if (slot) slot.hit = true;
          else if (!r.misses.includes(g)) r.misses.push(g);
        }
        return { success: true };
      },
    },
    score: (r, ctx) => {
      if (!r.board) build(r, ctx);
      return r.board.flatMap((s) => s.members.map((e) => ({ ...player(e), points: Math.max(1, Math.round(ctx.points() * (1 - (s.rank - 1) * 0.15))) })));
    },
    outcome: (r) => {
      const total = r.board.reduce((n, s) => n + s.count, 0);
      const hit = r.board.filter((s) => s.hit).reduce((n, s) => n + s.count, 0);
      return total ? { veeShare: hit / total } : { noContest: true };
    },
    view: (r, done) => ({
      prompt: r.prompt,
      board: (r.board || []).map((s) => ({ rank: s.rank, hit: s.hit, answer: done || s.hit ? s.answer : null, count: done || s.hit ? s.count : null })),
      misses: r.misses.slice(-4),
      hits: (r.board || []).filter((s) => s.hit).length,
    }),
    hints: () => ({ options: ['blanket', 'blankets', 'blanket', 'cocoa', 'hot cocoa', 'cocoa', 'cookies', 'cookie', 'candles', 'a good book', 'fuzzy socks'] }),
  }, deps);
}

module.exports = { anagramsOf, clusterAnswers, createUnscrambleGame, createEmojiRiddlesGame, createFinishSentenceGame, createTriviaGame, createThisOrThatGame, createCallItGame, createChatFavoritesGame };
