/**
 * Safety helpers for natural-language voice commands: negation and confirmations.
 */

const { normalizeUtterance, stripLeadingWake, words, sameWord } = require('./macro-voice');

const NEGATIONS = new Set(['dont', 'not', 'do not', 'never', 'cancel', 'stop', 'without', 'no']);

const ACTION_STEMS = [
  'mute',
  'unmute',
  'switch',
  'change',
  'scene',
  'clip',
  'raid',
  'commercial',
  'ad',
  'post',
  'send',
  'announce',
  'play',
  'trigger',
  'start',
  'reset',
  'pause',
  'resume',
];

const CONFIRM_WORDS = new Set(['yes', 'yeah', 'yep', 'confirm', 'confirmed', 'do', 'go', 'sure', 'okay', 'ok', 'affirmative']);
const CANCEL_WORDS = new Set(['no', 'nope', 'cancel', 'nevermind', 'never', 'stop', 'dont', 'abort']);

/** Tools that post publicly or affect the live channel — confirm unless user disables. */
const CONFIRMATION_REQUIRED_TOOLS = new Set([
  'send_twitch_message',
  'post_socials',
  'discord_send_message',
  'discord_announce_live',
  'discord_post_clip',
  'twitch_start_commercial',
  'start_raid',
]);

function haystack(utterance, wakeNames) {
  return stripLeadingWake(words(utterance), wakeNames || []);
}

function hasNegationNearAction(hay) {
  if (!hay.length) return false;
  let negIdx = -1;
  for (let i = 0; i < Math.min(hay.length, 8); i++) {
    if (NEGATIONS.has(hay[i])) negIdx = i;
    if (hay[i] === 'do' && hay[i + 1] === 'not') negIdx = i;
  }
  if (negIdx < 0) return false;
  for (let j = negIdx + 1; j < hay.length; j++) {
    const w = hay[j];
    if (ACTION_STEMS.some((stem) => sameWord(w, stem) || w.includes(stem))) {
      return true;
    }
  }
  return false;
}

/**
 * @param {string} utterance
 * @param {{ wakeNames?: string[] }} [opts]
 */
function utteranceIsNegated(utterance, opts = {}) {
  const hay = haystack(utterance, opts.wakeNames);
  if (!hay.length) return false;
  const text = hay.join(' ');
  if (/^no\s/.test(text) && hay.length > 1) return true;
  return hasNegationNearAction(hay);
}

function isConfirmationUtterance(utterance, wakeNames) {
  const hay = haystack(utterance, wakeNames);
  if (!hay.length) return false;
  if (hay.length <= 3 && hay.every((w) => CONFIRM_WORDS.has(w) || w === 'ahead' || w === 'it')) {
    if (hay.includes('do') && hay.includes('it')) return true;
    if (hay.some((w) => CONFIRM_WORDS.has(w))) return true;
  }
  const joined = hay.join(' ');
  return (
    joined === 'do it' ||
    joined === 'go ahead' ||
    joined === 'yes please' ||
    joined === 'confirmed' ||
    joined === 'confirm it'
  );
}

function isCancellationUtterance(utterance, wakeNames) {
  const hay = haystack(utterance, wakeNames);
  if (!hay.length) return false;
  if (hay.length <= 4 && hay.some((w) => CANCEL_WORDS.has(w))) {
    const joined = hay.join(' ');
    if (joined.includes('never mind') || joined.includes('nevermind')) return true;
    if (hay[0] === 'no' || hay[0] === 'cancel' || hay[0] === 'stop') return true;
  }
  return false;
}

function toolNeedsConfirmation(toolName, confirmRiskyEnabled) {
  if (!confirmRiskyEnabled) return false;
  return CONFIRMATION_REQUIRED_TOOLS.has(toolName);
}

function applyConfirmedFlag(toolName, args, confirmed) {
  if (toolName === 'start_raid') {
    return { ...args, confirmed: confirmed === true };
  }
  return args;
}

module.exports = {
  CONFIRMATION_REQUIRED_TOOLS,
  utteranceIsNegated,
  isConfirmationUtterance,
  isCancellationUtterance,
  toolNeedsConfirmation,
  applyConfirmedFlag,
};