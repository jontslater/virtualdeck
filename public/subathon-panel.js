/**
 * Subathon timer settings panel (Tools → Subathon Timer).
 */
(function () {
  const state = { config: null, overlayUrl: '', previewReady: false };

  function $(id) {
    return document.getElementById(id);
  }

  function api(name) {
    return window.electronAPI && window.electronAPI[name];
  }

  function readNumber(id, fallback) {
    const el = $(id);
    if (!el) return fallback;
    const n = Number(el.value);
    return Number.isFinite(n) ? n : fallback;
  }

  function setField(id, value) {
    const el = $(id);
    if (!el) return;
    if (el.type === 'checkbox') el.checked = !!value;
    else el.value = value != null ? value : '';
  }

  function msToHours(ms) {
    return Math.round(ms / (60 * 60 * 1000) * 100) / 100;
  }

  function hoursToMs(h) {
    return Math.max(0, Math.round(Number(h) * 60 * 60 * 1000));
  }

  function populateForm(cfg) {
    setField('subathon-start-hours', msToHours(cfg.startDurationMs));
    setField('subathon-sub-t1', cfg.subSecondsByTier['1000']);
    setField('subathon-sub-t2', cfg.subSecondsByTier['2000']);
    setField('subathon-sub-t3', cfg.subSecondsByTier['3000']);
    setField('subathon-resub-t1', cfg.resubSecondsByTier['1000']);
    setField('subathon-resub-t2', cfg.resubSecondsByTier['2000']);
    setField('subathon-resub-t3', cfg.resubSecondsByTier['3000']);
    setField('subathon-gift-seconds', cfg.giftSubSeconds);
    setField('subathon-bits-per', cfg.bitsPerChunk);
    setField('subathon-bits-seconds', cfg.secondsPerBitsChunk);
    setField('subathon-follow-seconds', cfg.followSeconds);
    setField('subathon-raid-seconds', cfg.raidSeconds);
    const ev = cfg.eventsEnabled || {};
    setField('subathon-ev-sub', ev.sub !== false);
    setField('subathon-ev-resub', ev.resub !== false);
    setField('subathon-ev-gift', ev.gift !== false);
    setField('subathon-ev-bits', ev.bits !== false);
    setField('subathon-ev-follow', !!ev.follow);
    setField('subathon-ev-raid', !!ev.raid);
    setField('subathon-label-text', cfg.labelText || 'SUBATHON');
    setField('subathon-show-label', cfg.showLabel !== false);
    setField('subathon-text-color', cfg.textColor || '#ffffff');
    setField('subathon-accent-color', cfg.accentColor || '#9146ff');
    setField('subathon-pos-x', cfg.positionX ?? 50);
    setField('subathon-pos-y', cfg.positionY ?? 12);
    setField('subathon-font-scale', cfg.fontScale ?? 1);
    setField('subathon-match-theme', cfg.matchTheme);
    setField('subathon-max-end-enabled', (cfg.maxEndAtMs || 0) > 0);
    if (cfg.maxEndAtMs) {
      const d = new Date(cfg.maxEndAtMs);
      const local = new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
      setField('subathon-max-end-local', local);
    } else {
      setField('subathon-max-end-local', '');
    }
    setField('subathon-multiplier', cfg.multiplier > 1 ? cfg.multiplier : 2);
    setField('subathon-multiplier-mins', 60);
    updateLiveDisplay(cfg);
  }

  function readForm(base) {
    const cfg = { ...base };
    cfg.startDurationMs = hoursToMs(readNumber('subathon-start-hours', 4));
    cfg.subSecondsByTier = {
      '1000': readNumber('subathon-sub-t1', 120),
      '2000': readNumber('subathon-sub-t2', 240),
      '3000': readNumber('subathon-sub-t3', 600),
    };
    cfg.resubSecondsByTier = {
      '1000': readNumber('subathon-resub-t1', 120),
      '2000': readNumber('subathon-resub-t2', 240),
      '3000': readNumber('subathon-resub-t3', 600),
    };
    cfg.giftSubSeconds = readNumber('subathon-gift-seconds', 60);
    cfg.bitsPerChunk = readNumber('subathon-bits-per', 100);
    cfg.secondsPerBitsChunk = readNumber('subathon-bits-seconds', 30);
    cfg.followSeconds = readNumber('subathon-follow-seconds', 0);
    cfg.raidSeconds = readNumber('subathon-raid-seconds', 0);
    cfg.eventsEnabled = {
      sub: $('subathon-ev-sub')?.checked !== false,
      resub: $('subathon-ev-resub')?.checked !== false,
      gift: $('subathon-ev-gift')?.checked !== false,
      bits: $('subathon-ev-bits')?.checked !== false,
      follow: !!$('subathon-ev-follow')?.checked,
      raid: !!$('subathon-ev-raid')?.checked,
    };
    cfg.labelText = $('subathon-label-text')?.value?.trim() || 'SUBATHON';
    cfg.showLabel = !!$('subathon-show-label')?.checked;
    cfg.textColor = $('subathon-text-color')?.value || '#ffffff';
    cfg.accentColor = $('subathon-accent-color')?.value || '#9146ff';
    cfg.positionX = readNumber('subathon-pos-x', 50);
    cfg.positionY = readNumber('subathon-pos-y', 12);
    cfg.fontScale = readNumber('subathon-font-scale', 1);
    cfg.matchTheme = !!$('subathon-match-theme')?.checked;
    if ($('subathon-max-end-enabled')?.checked) {
      const raw = $('subathon-max-end-local')?.value;
      cfg.maxEndAtMs = raw ? new Date(raw).getTime() : 0;
    } else {
      cfg.maxEndAtMs = 0;
    }
    return cfg;
  }

  function buildPreviewPayload(cfg) {
    const data = {
      remainingMs: cfg.remainingMs ?? cfg.startDurationMs,
      formatted:
        window.vdSubathonFormat?.(cfg.remainingMs) ||
        '4:00:00',
      timerState: cfg.timerState || 'idle',
      multiplier: cfg.multiplier || 1,
      multiplierActive: (cfg.multiplier || 1) > 1,
      config: cfg,
    };
    return data;
  }

  function pushPreviewToFrame() {
    const frame = $('subathon-preview-frame');
    if (!frame?.contentWindow || !state.previewReady) return;
    const payload = buildPreviewPayload(state.config || {});
    frame.contentWindow.postMessage({ type: 'subathonPreview', payload }, '*');
  }

  function fitPreview() {
    const viewport = document.querySelector('#subathon-panel-modal .subathon-preview-viewport');
    const stage = $('subathon-preview-stage');
    if (!viewport || !stage) return;
    const w = viewport.clientWidth;
    const h = viewport.clientHeight || (w > 0 ? (w * 9) / 16 : 0);
    if (w <= 0 || h <= 0) return;
    stage.style.transform = `scale(${Math.min(w / 1920, h / 1080)})`;
  }

  async function refreshOverlayUrl() {
    let url = '';
    if (api('getSubathonUrl')) url = await api('getSubathonUrl')();
    if (!url || String(url).includes('[native code]')) url = 'http://localhost:8080/subathon';
    state.overlayUrl = url;
    const el = $('subathon-overlay-url');
    if (el) el.textContent = url;
    const frame = $('subathon-preview-frame');
    if (frame && url) {
      state.previewReady = false;
      frame.onload = () => {
        state.previewReady = true;
        pushPreviewToFrame();
        fitPreview();
      };
      frame.src = `${url.split('?')[0]}?preview=1&t=${Date.now()}`;
    }
    fitPreview();
  }

  function updateLiveDisplay(cfg) {
    const el = $('subathon-live-remaining');
    const st = $('subathon-live-state');
    if (el && cfg) {
      const ms = cfg.remainingMs != null ? cfg.remainingMs : cfg.startDurationMs;
      const sec = Math.max(0, Math.ceil(ms / 1000));
      const h = Math.floor(sec / 3600);
      const m = Math.floor((sec % 3600) / 60);
      const s = sec % 60;
      const pad = (n) => String(n).padStart(2, '0');
      el.textContent = h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${m}:${pad(s)}`;
    }
    if (st && cfg) st.textContent = String(cfg.timerState || 'idle').toUpperCase();
  }

  async function loadPanel() {
    if (!api('getSubathonConfig')) return;
    state.config = await api('getSubathonConfig')();
    populateForm(state.config);
    await refreshOverlayUrl();
    if (api('testSubathon')) await api('testSubathon')();
    pushPreviewToFrame();
  }

  async function saveConfig() {
    const merged = readForm(state.config || {});
    if (api('saveSubathonConfig')) {
      const res = await api('saveSubathonConfig')(merged);
      if (res?.config) state.config = res.config;
    }
    pushPreviewToFrame();
    if (typeof showCustomAlert === 'function') showCustomAlert('Subathon settings saved.', 'success');
  }

  async function runControl(action, extra) {
    if (!api('subathonControl')) return;
    const res = await api('subathonControl')({ action, ...extra, source: 'panel' });
    if (res?.config) {
      state.config = res.config;
      updateLiveDisplay(state.config);
      pushPreviewToFrame();
    }
  }

  function closePanel() {
    $('subathon-panel-modal')?.classList.add('hidden');
  }

  function openPanel() {
    $('subathon-panel-modal')?.classList.remove('hidden');
    loadPanel();
  }

  function bind() {
    $('subathon-panel-close')?.addEventListener('click', closePanel);
    $('subathon-panel-backdrop')?.addEventListener('click', closePanel);
    $('subathon-save-btn')?.addEventListener('click', () => saveConfig());
    $('subathon-copy-url-btn')?.addEventListener('click', () => {
      const text = state.overlayUrl || $('subathon-overlay-url')?.textContent || '';
      navigator.clipboard?.writeText(text);
    });
    $('subathon-start-btn')?.addEventListener('click', () => runControl('start', {}));
    $('subathon-pause-btn')?.addEventListener('click', () => runControl('toggle-pause'));
    $('subathon-reset-btn')?.addEventListener('click', () => {
      if (confirm('Reset subathon timer?')) runControl('reset');
    });
    $('subathon-add-1m')?.addEventListener('click', () => runControl('add-time', { seconds: 60 }));
    $('subathon-add-5m')?.addEventListener('click', () => runControl('add-time', { seconds: 300 }));
    $('subathon-remove-1m')?.addEventListener('click', () => runControl('remove-time', { seconds: 60 }));
    $('subathon-sim-sub-btn')?.addEventListener('click', () =>
      runControl('simulate-event', {
        eventType: 'channel.subscribe',
        event: { tier: '1000', cumulative_months: 1 },
      }),
    );
    $('subathon-sim-bits-btn')?.addEventListener('click', () =>
      runControl('simulate-event', {
        eventType: 'channel.cheer',
        event: { bits: 500 },
      }),
    );
    $('subathon-happy-hour-btn')?.addEventListener('click', async () => {
      const mult = readNumber('subathon-multiplier', 2);
      const mins = readNumber('subathon-multiplier-mins', 60);
      await runControl('set-multiplier', { multiplier: mult, durationMinutes: mins });
    });
    $('subathon-match-theme')?.addEventListener('change', (e) => {
      if (!e.target.checked) return;
      const style = getComputedStyle(document.documentElement);
      setField('subathon-accent-color', style.getPropertyValue('--accent-primary').trim() || '#9146ff');
      setField('subathon-text-color', style.getPropertyValue('--text-primary').trim() || '#ffffff');
    });
    const scroll = document.querySelector('#subathon-panel-modal .subathon-scroll');
    scroll?.addEventListener('input', () => {
      state.config = readForm(state.config || {});
      pushPreviewToFrame();
    });
    if (api('onSubathonStateChanged')) {
      api('onSubathonStateChanged')((data) => {
        if (data?.config) state.config = { ...state.config, ...data.config, ...data };
        else if (data) state.config = { ...(state.config || {}), ...data };
        updateLiveDisplay(state.config);
        pushPreviewToFrame();
      });
    }
    window.addEventListener('resize', fitPreview);
  }

  document.addEventListener('DOMContentLoaded', () => {
    bind();
    $('menu-tools-subathon')?.addEventListener('click', (e) => {
      e.preventDefault();
      openPanel();
    });
  });

  window.vdSubathonPanel = { openPanel, closePanel, loadPanel };
})();