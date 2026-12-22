/**
 * When VirtualDeck (not Raven) should accept a voice command transcript.
 */

const { stripLeadingWake, words } = require('./macro-voice');
const { parseActivationMode } = require('./voice-command-config');

function utteranceCarriesWake(utterance, wakeNames) {
  const hay = stripLeadingWake(words(utterance), wakeNames || []);
  const full = words(utterance);
  return hay.length < full.length;
}

/**
 * @param {object} p
 * @param {string} p.activationMode wake | ptt | both
 * @param {boolean} [p.viaPtt] Raven or VD marked this as push-to-talk
 * @param {boolean} [p.viaWake] Raven marked wake path
 * @param {boolean} [p.pttWindowOpen] VD PTT key held or post-release acceptance window
 * @param {string} [p.utterance]
 * @param {string[]} [p.wakeNames]
 */
function evaluateVoiceActivationGate(p) {
  const mode = parseActivationMode(p.activationMode);
  const viaPtt = !!(p.viaPtt || p.pttWindowOpen);
  const viaWake = !!(p.viaWake || utteranceCarriesWake(p.utterance || '', p.wakeNames));

  if (mode === 'wake') {
    if (viaPtt && !viaWake) {
      return { accept: false, reason: 'activation_wake_only' };
    }
    return { accept: true };
  }
  if (mode === 'ptt') {
    if (!viaPtt) {
      return { accept: false, reason: 'activation_ptt_only' };
    }
    return { accept: true };
  }
  if (viaPtt || viaWake) return { accept: true };
  return { accept: false, reason: 'activation_need_wake_or_ptt' };
}

module.exports = {
  evaluateVoiceActivationGate,
  utteranceCarriesWake,
};