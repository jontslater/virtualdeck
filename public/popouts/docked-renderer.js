(function () {
  const api = window.popoutAPI;

  async function render() {
    const cfg = await api.getConfig();
    const body = document.getElementById('docked-body');
    const enabled = [...cfg.entries].filter((e) => e.enabled).sort((a, b) => a.order - b.order);
    body.innerHTML = '';
    for (const e of enabled) {
      const section = document.createElement('div');
      section.className = 'docked-panel';
      section.dataset.popoutId = e.id;
      const h = document.createElement('h3');
      h.textContent = e.id;
      section.appendChild(h);
      const inner = document.createElement('div');
      inner.className = 'docked-inner';
      inner.textContent = `Open ${e.id} panel — docked view mirrors enabled pop-outs.`;
      section.appendChild(inner);
      body.appendChild(section);
    }
    if (!enabled.length) {
      body.innerHTML =
        '<p style="color:var(--text-secondary)">Enable pop-outs in Preferences → Pop-out Manager.</p>';
    }
  }

  document.getElementById('btn-min').addEventListener('click', () => api.minimize());
  document.getElementById('btn-close').addEventListener('click', () => api.closeSelf());

  api.onPopoutsConfigChanged(() => void render());
  api.onTwitchChatEvent((evt) => {
    const chat = document.querySelector('.docked-panel[data-popout-id="chat"] .docked-inner');
    if (chat && evt && evt.message) {
      const line = document.createElement('div');
      line.className = 'chat-line';
      line.innerHTML = `<span class="chat-user">${evt.user}</span>: ${evt.message}`;
      chat.appendChild(line);
    }
  });
  api.onTwitchEventSub((evt) => {
    const feed = document.querySelector('.docked-panel[data-popout-id="events"] .docked-inner');
    if (feed && evt) {
      const line = document.createElement('div');
      line.className = 'event-item';
      line.textContent = evt.type || 'event';
      feed.insertBefore(line, feed.firstChild);
    }
  });
  api.onRavenReply((p) => {
    const feed = document.querySelector('.docked-panel[data-popout-id="raven"] .docked-inner');
    if (feed && p && p.text) {
      const line = document.createElement('div');
      line.className = 'raven-line';
      line.textContent = p.text;
      feed.appendChild(line);
    }
  });

  void render();
})();