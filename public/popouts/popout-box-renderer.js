(function () {
  const api = window.popoutAPI;
  const area = document.getElementById('popout-box-area');
  const subtitle = document.getElementById('popout-box-subtitle');

  let config = null;
  /** @type {Map<string, ReturnType<typeof vdPopoutSections.createPopoutSection>>} */
  const sections = new Map();
  let ticking = null;
  let dragSrcTile = null;

  function enabledEntries() {
    if (!config || !config.entries) return [];
    return config.entries
      .filter((e) => e.enabled)
      .slice()
      .sort((a, b) => (a.order || 0) - (b.order || 0));
  }

  function persistOrderFromDom() {
    const tiles = [...area.querySelectorAll('.popout-box-tile')];
    const idOrder = tiles.map((t) => t.getAttribute('data-section-id'));
    if (!config || !config.entries) return;
    idOrder.forEach((sid, idx) => {
      const ent = config.entries.find((e) => e.id === sid);
      if (ent) ent.order = idx;
    });
    void api.saveConfig({ ...config });
  }

  function wireTileDrag(tile) {
    const handle = tile.querySelector('.popout-box-tile-drag');
    if (!handle) return;
    handle.setAttribute('draggable', 'true');
    handle.addEventListener('dragstart', (ev) => {
      dragSrcTile = tile;
      tile.classList.add('popout-box-tile--dragging');
      ev.dataTransfer.effectAllowed = 'move';
      ev.dataTransfer.setData('text/plain', tile.getAttribute('data-section-id'));
    });
    handle.addEventListener('dragend', () => {
      tile.classList.remove('popout-box-tile--dragging');
      dragSrcTile = null;
      [...area.querySelectorAll('.popout-box-tile')].forEach((t) =>
        t.classList.remove('popout-box-tile--drop-target'),
      );
    });
    tile.addEventListener('dragover', (ev) => {
      if (!dragSrcTile || dragSrcTile === tile) return;
      ev.preventDefault();
      ev.dataTransfer.dropEffect = 'move';
      tile.classList.add('popout-box-tile--drop-target');
    });
    tile.addEventListener('dragleave', () => tile.classList.remove('popout-box-tile--drop-target'));
    tile.addEventListener('drop', (ev) => {
      ev.preventDefault();
      tile.classList.remove('popout-box-tile--drop-target');
      if (!dragSrcTile || dragSrcTile === tile) return;
      const rect = tile.getBoundingClientRect();
      const before = ev.clientY < rect.top + rect.height / 2;
      if (before) area.insertBefore(dragSrcTile, tile);
      else area.insertBefore(dragSrcTile, tile.nextSibling);
      persistOrderFromDom();
      layoutTiles();
    });
  }

  function layoutTiles() {
    const tiles = [...area.querySelectorAll('.popout-box-tile')];
    const n = tiles.length;
    area.classList.toggle('popout-box-tiles--single', n === 1);
    area.classList.toggle('popout-box-tiles--multi', n > 1);
    tiles.forEach((t) => {
      const sid = t.getAttribute('data-section-id');
      t.classList.toggle('popout-box-tile--wide', sid === 'buttons' && n > 1);
    });
  }

  async function buildTile(entry) {
    const tile = document.createElement('article');
    tile.className = 'popout-box-tile';
    tile.setAttribute('data-section-id', entry.id);
    if (entry.id === 'buttons') tile.classList.add('popout-box-tile--buttons');

    const head = document.createElement('header');
    head.className = 'popout-box-tile-head';
    const drag = document.createElement('span');
    drag.className = 'popout-box-tile-drag';
    drag.title = 'Drag to reorder';
    drag.textContent = '⋮⋮';
    const title = document.createElement('span');
    title.className = 'popout-box-tile-title';
    title.textContent =
      (window.vdPopoutSections && vdPopoutSections.TITLES[entry.id]) || entry.id;
    head.appendChild(drag);
    head.appendChild(title);
    tile.appendChild(head);

    const body = document.createElement('div');
    body.className = 'popout-box-tile-body';
    tile.appendChild(body);

    wireTileDrag(tile);

    const section =
      window.vdPopoutSections && vdPopoutSections.createPopoutSection(entry, body, api);
    if (!section) {
      body.textContent = 'Section module missing';
      return tile;
    }
    sections.set(entry.id, section);
    await section.render();
    return tile;
  }

  async function fullRender() {
    if (ticking) {
      clearInterval(ticking);
      ticking = null;
    }
    sections.clear();
    area.innerHTML = '';
    const entries = enabledEntries();
    if (subtitle) {
      subtitle.textContent =
        entries.length === 0
          ? 'Enable sections in Pop-out Manager'
          : `${entries.length} section${entries.length === 1 ? '' : 's'}`;
    }
    for (const entry of entries) {
      area.appendChild(await buildTile(entry));
    }
    layoutTiles();
    if (entries.some((e) => e.id === 'stats' || e.id === 'reminders')) {
      ticking = setInterval(() => {
        for (const s of sections.values()) s.tick();
      }, 2000);
    }
  }

  function dispatchConfig(payload) {
    if (!payload || !payload.entries) return;
    config = payload;
    void fullRender();
  }

  api.onPopoutsConfigChanged((p) => dispatchConfig(p));
  api.onTwitchChatEvent((evt) => {
    const s = sections.get('chat');
    if (s && evt) s.appendChat(evt);
  });
  api.onTwitchEventSub((evt) => {
    const s = sections.get('events');
    if (s && evt) s.pushEvent(evt);
  });
  api.onRavenReply((p) => {
    const s = sections.get('raven');
    if (s && p && p.text) s.pushRaven(p.text, p.source);
  });
  api.onMicSample((s) => {
    const sec = sections.get('reminders');
    if (sec) sec.onMicSample(s);
  });
  if (typeof api.onRefreshUi === 'function') {
    api.onRefreshUi(() => {
      const s = sections.get('buttons');
      if (s) void s.refreshButtons();
    });
  }

  document.getElementById('btn-min')?.addEventListener('click', () => api.minimize());
  document.getElementById('btn-close')?.addEventListener('click', () => api.closeSelf());

  api.getConfig().then((c) => {
    config = c;
    return fullRender();
  }).then(() => {
    setInterval(() => {
      for (const s of sections.values()) s.tick();
    }, 5000);
  });
})();