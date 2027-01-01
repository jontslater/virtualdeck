'use strict';

const { EventEmitter } = require('events');
const { normalizeChatMessage } = require('./message');

const TWITCH_USERS = [
  { user: 'pixelpanda', displayName: 'PixelPanda' },
  { user: 'modmaya', displayName: 'ModMaya' },
  { user: 'chatterbox', displayName: 'ChatterBox' },
  { user: 'lurkycloud', displayName: 'LurkyCloud' },
  { user: 'raidready', displayName: 'RaidReady' },
];

const TIKTOK_USERS = [
  { user: 'tiktok_tea', displayName: 'TeaLive' },
  { user: 'glowstick99', displayName: 'GlowStick99' },
  { user: 'dancebot', displayName: 'DanceBot' },
  { user: 'snackwave', displayName: 'SnackWave' },
  { user: 'nightowltt', displayName: 'NightOwlTT' },
];

const YOUTUBE_USERS = [
  { user: 'UCsimyt01', displayName: 'StreamKiwi' },
  { user: 'UCsimyt02', displayName: 'ChatLlama' },
  { user: 'UCsimyt03', displayName: 'QuizFox' },
  { user: 'UCsimyt04', displayName: 'ClipOtter' },
];

const CHATTER = [
  'hello chat!',
  'loving this stream',
  'GG',
  'what game is next?',
  'haha',
  'so close!',
  'lets gooo',
  'first time here',
  'that was clean',
  'any tips?',
];

const FILLER_WORDS = [
  'banana',
  'ocean',
  'guitar',
  'castle',
  'tiger',
  'coffee',
  'planet',
  'mirror',
  'rocket',
  'forest',
  'pizza',
  'shadow',
  'dragon',
  'window',
  'lemon',
  'bridge',
  'cloud',
  'robot',
  'flower',
  'hammer',
];

function pick(arr) {
  return arr[Math.floor(Math.random() * arr.length)];
}

/**
 * Injects realistic-shaped Twitch + TikTok + YouTube chat (including bare-word guesses).
 */
function createTestModeInjector(deps = {}) {
  const emitter = new EventEmitter();
  let timer = null;
  let tick = 0;
  let running = false;
  /** @type {string[]} */
  let hintWords = FILLER_WORDS.slice();

  function setHintWords(words) {
    if (Array.isArray(words) && words.length) {
      hintWords = words.map((w) => String(w).toLowerCase()).filter(Boolean);
    }
  }

  function emitMessage(platform, userMeta, text, extra = {}) {
    const msg = normalizeChatMessage({
      platform,
      user: userMeta.user,
      displayName: userMeta.displayName,
      message: text,
      timestamp: Date.now(),
      simulated: true,
      badges: platform === 'twitch' && userMeta.user === 'modmaya' ? { moderator: '1' } : {},
      ...extra,
    });
    emitter.emit('chat', msg);
    return msg;
  }

  function platformForTick(n) {
    const mod = n % 3;
    if (mod === 0) return 'twitch';
    if (mod === 1) return 'tiktok';
    return 'youtube';
  }

  function usersFor(platform) {
    if (platform === 'tiktok') return TIKTOK_USERS;
    if (platform === 'youtube') return YOUTUBE_USERS;
    return TWITCH_USERS;
  }

  let getGameHints = null;
  let gameMode = null;

  /** Simulated play for the active game: every platform takes part. */
  function gameStep() {
    const h = getGameHints && getGameHints();
    const platform = (h && h.platform) || platformForTick(tick);
    const users = usersFor(platform);
    const user = users[Math.floor(tick / 3) % users.length];
    let text = pick(CHATTER.filter((c) => c.includes(' ')));
    if (h && (h.options || tick % 7 !== 6)) {
      if (h.options && h.options.length) text = pick(h.options);
      else if (h.right && h.right.length) {
        const slot = (users.indexOf(user) + platform.length) % 4;
        text = slot !== 0 || !h.wrong || !h.wrong.length ? pick(h.right) : pick(h.wrong);
      }
    }
    emitMessage(platform, user, text);
  }

  function step() {
    tick += 1;
    if (gameMode && gameMode()) { gameStep(); return; }
    const platform = platformForTick(tick);
    const user = pick(usersFor(platform));

    // Mix chatter with bare-word guesses so the word game can be exercised offline.
    let text;
    if (tick % 3 === 0) {
      text = pick(hintWords.length ? hintWords : FILLER_WORDS);
    } else if (tick % 7 === 0) {
      text = `${pick(CHATTER)} ${pick(FILLER_WORDS)}`; // multi-word → ignored by guess parser
    } else if (tick % 11 === 0) {
      text = `!join`; // optional join command (ignored by word guess)
    } else if (tick % 13 === 0) {
      text = `!guess ${pick(FILLER_WORDS)}`; // command form → ignored by bare-word parser
    } else {
      text = pick(CHATTER);
    }

    emitMessage(platform, user, text);
  }

  function start(intervalMs = 2200) {
    stop();
    running = true;
    tick = 0;
    // Immediate burst so UI/tests don't wait for the first interval.
    if (gameMode && gameMode()) {
      for (let i = 0; i < 3; i += 1) step();
    } else {
    emitMessage('twitch', TWITCH_USERS[0], 'hello from simulated Twitch');
    emitMessage('tiktok', TIKTOK_USERS[0], 'hello from simulated TikTok');
    emitMessage('youtube', YOUTUBE_USERS[0], 'hello from simulated YouTube');
    emitMessage('twitch', TWITCH_USERS[1], 'apple');
    emitMessage('tiktok', TIKTOK_USERS[1], 'ocean');
    emitMessage('youtube', YOUTUBE_USERS[1], 'castle');
    }
    timer = setInterval(step, Math.max(800, Number(intervalMs) || 2200));
    if (typeof timer.unref === 'function') timer.unref();
    return { success: true };
  }

  function stop() {
    running = false;
    if (timer) clearInterval(timer);
    timer = null;
    return { success: true };
  }

  function isRunning() {
    return running;
  }

  /** One-shot injection for unit tests. */
  function inject(platform, user, message, extra) {
    return emitMessage(platform, { user, displayName: user }, message, extra);
  }

  return {
    start,
    stop,
    isRunning,
    inject,
    step,
    useGameHints(isOn, get) { gameMode = isOn; getGameHints = get; },
    setHintWords,
    on: emitter.on.bind(emitter),
    off: emitter.off.bind(emitter),
  };
}

module.exports = {
  createTestModeInjector,
  TWITCH_USERS,
  TIKTOK_USERS,
  YOUTUBE_USERS,
  FILLER_WORDS,
};
