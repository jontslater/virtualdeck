(function () {
  const api = window.promisesRecapAPI;
  if (!api) return;

  let recap = null;
  const params = new URLSearchParams(window.location.search);
  let recapId = params.get('recapId') || '';

  const listEl = document.getElementById('pr-list');
  const subEl = document.getElementById('pr-sub');

  function formatOffset(ms) {
    if (ms == null || !Number.isFinite(ms)) return '';
    const sec = Math.floor(ms / 1000);
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${m}:${String(s).padStart(2, '0')}`;
  }

  function render() {
    if (!recap) return;
    subEl.textContent = `Saved ${new Date(recap.createdAt || Date.now()).toLocaleString()} · ${recap.meta?.source === 'ai' ? 'AI refined' : 'Local heuristics only'}`;
    listEl.innerHTML = '';
    (recap.items || []).forEach((it, idx) => {
      const div = document.createElement('div');
      div.className = 'pr-item';
      div.dataset.idx = String(idx);
      const vodLink =
        it.vodUrl && it.vodUrl.length
          ? `<a href="${it.vodUrl}" target="_blank" rel="noopener">VOD ${formatOffset(it.streamOffsetMs)}</a>`
          : formatOffset(it.streamOffsetMs)
            ? `At ${formatOffset(it.streamOffsetMs)}`
            : '';
      div.innerHTML = `
        <div class="pr-item-row">
          <input type="checkbox" class="pr-check" ${it.checked ? 'checked' : ''} />
          <div style="flex:1">
            <div><strong class="pr-item-text">${escapeHtml(it.item)}</strong> <span class="pr-meta">(${escapeHtml(it.category)})</span></div>
            ${it.quote ? `<div class="pr-quote">"${escapeHtml(it.quote)}"</div>` : ''}
            <div class="pr-meta">${vodLink}</div>
          </div>
          <button type="button" class="pr-edit">Edit</button>
          <button type="button" class="pr-del">Delete</button>
        </div>
      `;
      listEl.appendChild(div);
    });
    bindItemHandlers();
  }

  function escapeHtml(s) {
    return String(s || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  }

  async function persist() {
    if (!recap) return;
    await api.save(recap);
  }

  function bindItemHandlers() {
    listEl.querySelectorAll('.pr-check').forEach((el, idx) => {
      el.addEventListener('change', () => {
        recap.items[idx].checked = el.checked;
        void persist();
      });
    });
    listEl.querySelectorAll('.pr-del').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.closest('.pr-item').dataset.idx);
        recap.items.splice(idx, 1);
        render();
        void persist();
      });
    });
    listEl.querySelectorAll('.pr-edit').forEach((btn) => {
      btn.addEventListener('click', () => {
        const row = btn.closest('.pr-item');
        const idx = Number(row.dataset.idx);
        const it = recap.items[idx];
        const input = document.createElement('input');
        input.className = 'pr-edit-input preference-input';
        input.value = it.item;
        row.querySelector('.pr-item-text').replaceWith(input);
        input.focus();
        const done = () => {
          it.item = input.value.trim() || it.item;
          render();
          void persist();
        };
        input.addEventListener('blur', done);
        input.addEventListener('keydown', (e) => {
          if (e.key === 'Enter') done();
        });
      });
    });
  }

  function asPlainList() {
    return (recap.items || [])
      .map((it) => `[${it.checked ? 'x' : ' '}] ${it.item} (${it.category})`)
      .join('\n');
  }

  document.getElementById('pr-copy')?.addEventListener('click', () => {
    void navigator.clipboard.writeText(asPlainList());
  });

  document.getElementById('pr-export-txt')?.addEventListener('click', () => {
    download('promises-recap.txt', asPlainList());
  });

  document.getElementById('pr-export-md')?.addEventListener('click', () => {
    const lines = ['# Stream promises recap', ''];
    for (const it of recap.items || []) {
      lines.push(`- [${it.checked ? 'x' : ' '}] **${it.item}** (${it.category})`);
      if (it.quote) lines.push(`  > ${it.quote}`);
    }
    download('promises-recap.md', lines.join('\n'));
  });

  document.getElementById('pr-discord')?.addEventListener('click', async () => {
    const r = await api.exportDiscord(recap.id);
    if (!r?.ok) alert(r?.error === 'no_webhook' ? 'Set a Discord webhook in Settings → Preferences.' : 'Discord send failed.');
    else alert('Sent to Discord webhook.');
  });

  function download(name, text) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type: 'text/plain' }));
    a.download = name;
    a.click();
  }

  async function load(id) {
    recap = await api.get(id);
    render();
  }

  api.onLoad((p) => {
    if (p?.recapId) {
      recapId = p.recapId;
      void load(recapId);
    }
  });

  if (recapId) void load(recapId);
})();