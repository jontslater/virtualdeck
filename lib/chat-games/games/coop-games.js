'use strict';

const { createGame, createDeck, shuffle, pick, player } = require('./base');
const { normalizeAnswer } = require('../guess-stream');
const { messageTime } = require('../round-collector');
const { containsProfanity } = require('../profanity');

const word = (g) => {
  const n = normalizeAnswer(g.text);
  return /^[a-z]+$/.test(n) ? n : '';
};
const no = (reason) => ({ accepted: false, reason });

/** Most-submitted value wins; ties go to the earliest platform timestamp. */
function topCandidate(cands) {
  const groups = new Map();
  for (const c of cands) {
    const g = groups.get(c.value) || { value: c.value, voters: [], first: c };
    g.voters.push(c);
    if (c.t < g.first.t) g.first = c;
    groups.set(c.value, g);
  }
  return [...groups.values()].sort((a, b) => b.voters.length - a.voters.length || a.first.t - b.first.t)[0] || null;
}

function addCredit(r, p, pts) {
  const cur = r.credit.get(p.userKey) || { ...player(p), points: 0 };
  cur.points += pts;
  r.credit.set(p.userKey, cur);
}

function windowed(r, ctx, ms) {
  r.windowMs = ms;
  r.windowEnd = ctx.now() + ms;
  r.cands = [];
  r.remainingMs = () => Math.max(0, r.windowEnd - ctx.now());
  return r;
}

const coop = {
  timed: false,
  score: (r) => [...r.credit.values()],
  outcome: (r) => ({ chatWon: Boolean(r.won) }),
};

function createSaveTheCandleGame(deps) {
  const next = createDeck(() => deps.content.UNSCRAMBLE_WORDS.filter((w) => /^[a-z]{5,10}$/.test(w.word)));
  const solved = (r) => [...r.answer].every((ch) => r.used.has(ch));
  const win = (r, ctx) => {
    r.won = true;
    for (const p of r.participants.values()) addCredit(r, p, ctx.points());
    ctx.finish();
  };
  const apply = (r, ctx) => {
    const top = topCandidate(r.cands);
    r.cands = [];
    r.windowEnd = ctx.now() + r.windowMs;
    if (!top) return;
    r.used.add(top.value);
    r.last = top.value.toUpperCase();
    if (r.answer.includes(top.value)) {
      if (solved(r)) win(r, ctx);
    } else {
      r.wrong.push(top.value.toUpperCase());
      r.candle -= 1;
      if (r.candle <= 0) ctx.finish();
    }
  };
  return createGame('save-the-candle', {
    ...coop,
    setup: (o, ctx) => {
      const item = o.word ? { word: String(o.word).toLowerCase(), category: o.category || '' } : next();
      const max = Number(o.candle) || 6;
      return windowed({
        answer: item.word, category: item.category, candle: max, max, used: new Set(), wrong: [],
        solvers: new Map(), tries: new Map(), credit: new Map(), won: false, last: null, solveUntil: 0,
      }, ctx, Number(o.windowMs) || deps.candleWindowMs || 18000);
    },
    guess: (r, g, ctx) => {
      const w = word(g);
      if (!w) return no('invalid');
      if (w.length === 1) {
        if (r.used.has(w)) return no('used');
        r.cands = r.cands.filter((c) => c.userKey !== g.userKey);
        r.cands.push({ ...player(g), value: w, t: messageTime(g, ctx.now()) });
        r.participants.set(g.userKey, player(g));
        return { accepted: true };
      }
      // Only words of the right length are solve attempts, so normal chatter is ignored.
      if (w.length !== r.answer.length) return no('length');
      if (r.solvers.has(g.userKey)) return no('already-correct');
      const tries = r.tries.get(g.userKey) || 0;
      if (tries >= 2) return no('cap');
      r.tries.set(g.userKey, tries + 1);
      if (w === r.answer) {
        r.solvers.set(g.userKey, player(g));
        r.participants.set(g.userKey, player(g));
        // Give slower platforms time for their solves to arrive too.
        if (!r.solveUntil) r.solveUntil = ctx.now() + (deps.solveGraceMs ?? 15000);
      }
      return { accepted: true, correct: w === r.answer };
    },
    tick: (r, ctx) => {
      if (r.solveUntil && ctx.now() >= r.solveUntil) return win(r, ctx);
      if (ctx.now() >= r.windowEnd) {
        if (r.solveUntil) { r.cands = []; r.windowEnd = ctx.now() + r.windowMs; return undefined; }
        apply(r, ctx);
      }
      return undefined;
    },
    onReveal: (r, ctx) => { if (r.solvers.size) win(r, ctx); return null; },
    actions: { 'next-turn': (r, p, ctx) => { if (r.status === 'active' && !r.solveUntil) apply(r, ctx); } },
    mask: (r, t) => normalizeAnswer(t) === r.answer,
    progress: (r) => ({ value: r.won ? r.answer.length : [...r.answer].filter((ch) => r.used.has(ch)).length, goal: r.answer.length, label: 'letters found', won: r.won }),
    view: (r, done) => {
      const votes = {};
      for (const c of r.cands) votes[c.value] = (votes[c.value] || 0) + 1;
      return {
        pattern: [...r.answer].map((ch) => (done || r.used.has(ch) ? ch.toUpperCase() : '')),
        category: r.category, candle: r.candle, max: r.max, wrong: r.wrong, won: r.won, solving: r.solvers.size > 0,
        votes: Object.entries(votes).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([l, n]) => ({ letter: l.toUpperCase(), n })),
      };
    },
    hints: (r) => {
      const good = [...new Set(r.answer)].filter((ch) => !r.used.has(ch));
      const bad = [...'zxqjk'].filter((ch) => !r.used.has(ch) && !r.answer.includes(ch));
      return { right: good.length ? [good[0], good[0], pick(good)] : [r.answer], wrong: bad.length ? bad : good };
    },
  }, deps);
}

function scoreGuess(secret, guess) {
  const res = Array(5).fill('absent');
  const left = {};
  for (let i = 0; i < 5; i += 1) {
    if (guess[i] === secret[i]) res[i] = 'correct';
    else left[secret[i]] = (left[secret[i]] || 0) + 1;
  }
  for (let i = 0; i < 5; i += 1) {
    if (res[i] !== 'correct' && left[guess[i]]) { res[i] = 'present'; left[guess[i]] -= 1; }
  }
  return res;
}

function createFiveLetterGame(deps) {
  const next = createDeck(() => deps.content.WORDLE_ANSWERS);
  let dict = null;
  const ROWS = 6;
  const apply = (r, ctx) => {
    r.windowEnd = ctx.now() + r.windowMs;
    const solves = r.cands.filter((c) => c.value === r.answer);
    const top = topCandidate(r.cands);
    r.cands = [];
    if (!top) return;
    const chosen = solves.length ? topCandidate(solves) : top;
    const tiles = scoreGuess(r.answer, chosen.value);
    r.rows.push({ word: chosen.value, tiles, name: chosen.first.displayName, platform: chosen.first.platform });
    r.guessed.add(chosen.value);
    // Partial credit only for letters this guess newly uncovers.
    let found = 0;
    tiles.forEach((t, i) => {
      const key = t === 'correct' ? `${i}${chosen.value[i]}` : t === 'present' ? chosen.value[i] : null;
      if (key && !r.known.has(key)) {
        r.known.add(key);
        r.known.add(chosen.value[i]);
        found += t === 'correct' ? 2 : 1;
      }
    });
    if (solves.length) {
      r.won = true;
      for (const s of solves) addCredit(r, s, ctx.points());
      ctx.finish();
      return;
    }
    if (found) for (const v of chosen.voters) addCredit(r, v, found);
    if (r.rows.length >= ROWS) ctx.finish();
  };
  return createGame('five-letter', {
    ...coop,
    setup: (o, ctx) => windowed({
      answer: o.word ? String(o.word).toLowerCase() : next(), rows: [], guessed: new Set(), known: new Set(),
      credit: new Map(), won: false, perViewer: new Map(),
    }, ctx, Number(o.windowMs) || deps.fiveWindowMs || 15000),
    guess: (r, g, ctx) => {
      const w = word(g);
      if (w.length !== 5) return no('not-five');
      dict = dict || new Set([...deps.content.WORDLE_GUESSES, ...deps.content.WORDLE_ANSWERS]);
      if (w !== r.answer && (!dict.has(w) || containsProfanity(w))) return no('not-dictionary');
      if (r.guessed.has(w)) return no('duplicate');
      if (r.cands.some((c) => c.userKey === g.userKey)) return no('cap');
      r.cands.push({ ...player(g), value: w, t: messageTime(g, ctx.now()) });
      r.participants.set(g.userKey, player(g));
      return { accepted: true, correct: w === r.answer };
    },
    tick: (r, ctx) => { if (ctx.now() >= r.windowEnd) apply(r, ctx); },
    onReveal: (r, ctx) => { if (r.cands.some((c) => c.value === r.answer)) apply(r, ctx); return null; },
    actions: { 'next-turn': (r, p, ctx) => { if (r.status === 'active') apply(r, ctx); } },
    mask: (r, t) => normalizeAnswer(t) === r.answer,
    view: (r) => ({ rows: r.rows, maxRows: ROWS, candidates: r.cands.length, won: r.won }),
    hints: (r) => {
      const pool = shuffle(deps.content.WORDLE_ANSWERS).filter((w) => !r.guessed.has(w) && w !== r.answer).slice(0, 40)
        .sort((a, b) => scoreGuess(r.answer, b).filter((t) => t !== 'absent').length - scoreGuess(r.answer, a).filter((t) => t !== 'absent').length);
      const opts = pool.slice(0, 3).filter((w) => !containsProfanity(w));
      return { options: r.rows.length >= 3 ? [r.answer, ...opts] : opts };
    },
  }, deps);
}

function createWordChainGame(deps) {
  const cats = deps.content.WORD_CHAIN_CATEGORIES;
  let common = null;
  const apply = (r, ctx) => {
    const top = topCandidate(r.cands);
    r.cands = [];
    r.windowEnd = ctx.now() + r.windowMs;
    if (!top) {
      r.misses += 1;
      if (r.misses >= 3) ctx.finish();
      return;
    }
    r.misses = 0;
    r.chain.push({ word: top.value, platform: top.first.platform, name: top.first.displayName });
    r.used.add(top.value);
    for (const v of top.voters) addCredit(r, v, Math.max(1, Math.round(ctx.points() / 2)));
    if (r.chain.length - 1 >= r.goal) { r.won = true; ctx.finish(); }
  };
  const last = (r) => r.chain[r.chain.length - 1].word.slice(-1);
  const options = (r) => r.pool.filter((w) => w[0] === last(r) && !r.used.has(w));
  return createGame('word-chain', {
    ...coop,
    keep: (o) => ({ category: o.category }),
    setup: (o, ctx) => {
      const category = cats[o.category] ? o.category : 'any';
      common = common || new Set([...deps.content.COMMON_WORDS, ...Object.values(cats).flat()]);
      const pool = category === 'any' ? Object.values(cats).flat() : cats[category];
      const seed = o.seed ? String(o.seed).toLowerCase() : pick(pool.filter((w) => pool.filter((x) => x[0] === w.slice(-1)).length >= 5)) || pool[0];
      return windowed({
        category, pool, dict: category === 'any' ? common : new Set(pool),
        chain: [{ word: seed }], used: new Set([seed]), misses: 0, goal: Number(o.goal) || 10, credit: new Map(), won: false,
      }, ctx, Number(o.windowMs) || deps.chainWindowMs || 20000);
    },
    guess: (r, g, ctx) => {
      const w = word(g);
      if (w.length < 3) return no('invalid');
      if (w[0] !== last(r)) return no('letter');
      if (r.used.has(w)) return no('repeat');
      if (!r.dict.has(w) || containsProfanity(w)) return no('invalid');
      if (r.cands.some((c) => c.userKey === g.userKey)) return no('cap');
      r.cands.push({ ...player(g), value: w, t: messageTime(g, ctx.now()) });
      r.participants.set(g.userKey, player(g));
      return { accepted: true };
    },
    tick: (r, ctx) => {
      // Skip dead ends such as a word ending in "x".
      if (!r.cands.length && r.category !== 'any' && !options(r).length) {
        const seed = pick(r.pool.filter((w) => !r.used.has(w)));
        if (seed) { r.used.add(seed); r.chain.push({ word: seed, bridge: true }); r.goal += 1; }
      }
      if (ctx.now() >= r.windowEnd) apply(r, ctx);
    },
    onReveal: (r, ctx) => { if (r.cands.length) apply(r, ctx); return null; },
    actions: { 'next-turn': (r, p, ctx) => { if (r.status === 'active') apply(r, ctx); } },
    progress: (r) => ({ value: r.chain.filter((c) => c.platform).length, goal: r.goal - r.chain.filter((c) => c.bridge).length, label: 'words', won: r.won }),
    view: (r) => ({
      chain: r.chain.slice(-10), length: r.chain.filter((c) => c.platform).length,
      goal: r.goal - r.chain.filter((c) => c.bridge).length,
      next: last(r).toUpperCase(), category: r.category, candidates: r.cands.length, misses: r.misses, won: r.won,
    }),
    hints: (r) => ({ options: shuffle(options(r)).slice(0, 4) }),
  }, deps);
}

module.exports = { createSaveTheCandleGame, createFiveLetterGame, createWordChainGame, scoreGuess, topCandidate };
