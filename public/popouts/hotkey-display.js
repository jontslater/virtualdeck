(function (root) {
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

  function appendPopoutHotkeyBadge(buttonEl, hotkeyText, options) {
    const opts = options && typeof options === 'object' ? options : {};
    const hkText = String(hotkeyText || '').trim();
    if (!hkText) return null;
    const words = tokenizeHotkeyWords(hkText);
    if (!words.length) return null;
    const hk = document.createElement('span');
    hk.className = 'sound-hotkey popout-btn-hotkey';
    if (opts.centered) hk.classList.add('popout-btn-hotkey--center');
    hk.title = hkText;
    const density = hotkeyDensityClass(words.length);
    if (density) hk.classList.add(density);
    for (const w of words) {
      const span = document.createElement('span');
      span.className = 'popout-hk-word';
      span.textContent = w;
      hk.appendChild(span);
    }
    buttonEl.appendChild(hk);
    return hk;
  }

  const api = { tokenizeHotkeyWords, hotkeyDensityClass, appendPopoutHotkeyBadge };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.vdPopoutHotkeyDisplay = api;
})(typeof window !== 'undefined' ? window : null);