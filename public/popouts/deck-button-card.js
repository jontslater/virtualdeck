(function () {
  function insertAppIcon(card, iconSrc, altText) {
    if (!card || !iconSrc) return;
    const img = document.createElement('img');
    img.className = 'app-icon';
    img.alt = altText || 'App';
    img.draggable = false;
    img.src = iconSrc;
    const anchor = card.querySelector('.sound-type');
    if (anchor) card.insertBefore(img, anchor);
    else card.appendChild(img);
  }

  /**
   * @param {object} button enriched pop-out button payload
   * @param {{ showHotkeys?: boolean, onTrigger?: (b: object) => void }} opts
   */
  function createPopoutSoundCard(button, opts = {}) {
    const card = document.createElement('div');
    card.className = 'sound-card sound-card--popout';
    card.dataset.buttonId = button.id;
    card.setAttribute('role', 'button');
    card.tabIndex = 0;
    if (button.pathMissing) card.classList.add('sound-card--path-missing');

    card.innerHTML = `
      <div class="sound-type">${button.typeLabel || button.type || 'sound'}</div>
      <div class="sound-name">${button.label || button.id || 'Unnamed'}</div>
    `;

    if (button.iconUrl) insertAppIcon(card, button.iconUrl, button.label);

    const showHotkeys = opts.showHotkeys !== false;
    const hkText = button.hotkey && String(button.hotkey).trim();
    if (showHotkeys && hkText && window.vdPopoutHotkeyDisplay) {
      window.vdPopoutHotkeyDisplay.appendPopoutHotkeyBadge(card, hkText, { centered: true });
    }

    const trigger = () => {
      if (typeof opts.onTrigger === 'function') opts.onTrigger(button);
    };
    card.addEventListener('click', trigger);
    card.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        trigger();
      }
    });
    return card;
  }

  window.vdPopoutDeckButtonCard = { createPopoutSoundCard, insertAppIcon };
})();