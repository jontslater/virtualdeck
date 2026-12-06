'use strict';

/**
 * Split a hotkey label into display words for pop-out badges.
 * Splits on + (modifier chains) and whitespace within multi-word key names (e.g. Page Down).
 * Never splits inside a single word.
 */
function tokenizeHotkeyWords(hotkey) {
  const raw = String(hotkey || '').trim();
  if (!raw) return [];
  const segments = raw.split(/\s*\+\s*/);
  const words = [];
  for (const segment of segments) {
    const part = segment.trim();
    if (!part) continue;
    if (/\s/.test(part)) {
      for (const w of part.split(/\s+/)) {
        const word = w.trim();
        if (word) words.push(word);
      }
    } else {
      words.push(part);
    }
  }
  return words;
}

function hotkeyDensityClass(wordCount) {
  if (wordCount >= 5) return 'popout-btn-hotkey--compact';
  if (wordCount >= 4) return 'popout-btn-hotkey--small';
  return '';
}

module.exports = { tokenizeHotkeyWords, hotkeyDensityClass };