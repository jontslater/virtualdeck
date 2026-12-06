/**
 * Subathon timer settings panel (Tools → Subathon Timer).
 */
(function () {
  const SKIN_PRESETS = {
    default: {
      layoutStyle: 'boxed',
      fontFamily: "'Segoe UI', system-ui, sans-serif",
      fontSizePx: 72,
      textColor: '#ffffff',
      accentColor: '#9146ff',
      borderColor: '#9146ff',
      backgroundColor: '#0c1018',
      backgroundOpacity: 82,
      backgroundTransparent: false,
      bumpColor: '#9146ff',
      labelText: 'SUBATHON',
    },
    'christmas-neon': {
      layoutStyle: 'neon',
      fontFamily: "'Segoe UI', system-ui, sans-serif",
      fontSizePx: 76,
      textColor: '#FFFFFF',
      accentColor: '#FFCD28',
      borderColor: '#28AA50',
      backgroundColor: '#14183C',
      backgroundOpacity: 88,
      backgroundTransparent: false,
      bumpColor: '#E62832',
      labelText: 'HOLIDAY SUBATHON',
    },
  };

  const state = { config: null, overlayUrl: '', previewReady: false, previewPoll: null };
  let liveSaveTimer = null;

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

  function readTierMap(prefix) {
    return {
      '1000': readNumber(`${prefix}-t1`, 0),
      '2000': readNumber(`${prefix}-t2`, 0),
      '3000': readNumber(`${prefix}-t3`, 0),
      prime: readNumber(`${prefix}-prime`, 0),
    };
  }

  function setTierMap(prefix, map) {
    setField(`${prefix}-t1`, map['1000']);
    setField(`${prefix}-t2`, map['2000']);
    setField(`${prefix}-t3`, map['3000']);
    setField(`${prefix}-prime`, map.prime);
  }

  function msToHours(ms) {
    return Math.round((ms / (60 * 60 * 1000)) * 100) / 100;
  }

  function hoursToMs(h) {
    return Math.max(0, Math.round(Number(h) * 60 * 60 * 1000));
  }

  function resolveBackgroundRgba(cfg) {
    if (cfg.backgroundTransparent) return 'transparent';
    const hex = String(cfg.backgroundColor || '#0c1018').replace('#', '');
    const full = hex.length === 3 ? hex.split('').map((c) => c + c).join('') : hex;
    const r = parseInt(full.slice(0, 2), 16) || 12;
    const g = parseInt(full.slice(2, 4), 16) || 16;
    const b = parseInt(full.slice(4, 6), 16) || 24;
    const op = Math.max(0, Math.min(100, cfg.backgroundOpacity ?? 82)) / 100;
    return `rgba(${r}, ${g}, ${b}, ${op.toFixed(2)})`;
  }

  function formatMs(ms, timeFormat) {
    if (window.vdSubathonFormatDuration) {
      return window.vdSubathonFormatDuration(ms, timeFormat || 'auto');
    }
    return '4:00:00';
  }

  function populateForm(cfg) {
    setField('subathon-start-hours', msToHours(cfg.startDurationMs));
    setTierMap('subathon-sub', cfg.subSecondsByTier || {});
    setTierMap('subathon-resub', cfg.resubSecondsByTier || {});
    setTierMap('subathon-gift', cfg.giftSubSecondsByTier || {});
    setField('subathon-bits-per', cfg.bitsPerChunk);
    setField('subathon-bits-seconds', cfg.secondsPerBitsChunk);
    setField('subathon-bits-min', cfg.bitsMinimumBits || 0);
    setField('subathon-follow-seconds', cfg.followSeconds);
    setField('subathon-raid-seconds', cfg.raidSeconds);
    const ev = cfg.eventsEnabled || {};
    setField('subathon-ev-sub', ev.sub !== false);
    setField('subathon-ev-resub', ev.resub !== false);
    setField('subathon-ev-gift', ev.gift !== false);
    setField('subathon-ev-bits', ev.bits !== false);
    setField('subathon-ev-follow', !!ev.follow);
    setField('subathon-ev-raid', !!ev.raid);

    const preset = cfg.skinPreset || 'default';
    setField('subathon-skin-preset', preset === 'custom' ? 'custom' : preset);
    setField('subathon-layout-style', cfg.layoutStyle || 'boxed');
    setField('subathon-time-format', cfg.timeFormat || 'auto');
    setField('subathon-label-text', cfg.labelText || 'SUBATHON');
    setField('subathon-show-label', cfg.showLabel !== false);
    setField('subathon-font-family', (cfg.fontFamily || '').replace(/'/g, ''));
    setField('subathon-font-size', cfg.fontSizePx || 72);
    setField('subathon-font-scale', cfg.fontScale ?? 1);
    setField('subathon-text-color', cfg.textColor || '#ffffff');
    setField('subathon-accent-color', cfg.accentColor || '#9146ff');
    setField('subathon-border-color', cfg.borderColor || cfg.accentColor || '#9146ff');
    setField('subathon-bg-transparent', !!cfg.backgroundTransparent);
    setField('subathon-bg-color', cfg.backgroundColor || '#0c1018');
    setField('subathon-bg-opacity', cfg.backgroundOpacity ?? 82);
    setField('subathon-bump-color', cfg.bumpColor || cfg.accentColor || '#9146ff');
    setField('subathon-bump-anim-style', cfg.bumpAnimationStyle || 'float');
    setField('subathon-bump-enabled', cfg.bumpAnimation !== false);
    setField('subathon-sound-enabled', !!cfg.addTimeSoundEnabled);
    setField('subathon-sound-path', cfg.addTimeSoundPath || '');
    setField('subathon-sound-volume', Math.round((cfg.addTimeSoundVolume ?? 0.7) * 100));
    setField('subathon-match-theme', cfg.matchTheme);
    setField('subathon-pos-x', cfg.positionX ?? 50);
    setField('subathon-pos-y', cfg.positionY ?? 12);
    setField('subathon-max-end-enabled', (cfg.maxEndAtMs || 0) > 0);
    if (cfg.maxEndAtMs) {
      const d = new Date(cfg.maxEndAtMs);
      const local = new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
      setField('subathon-max-end-local', local);
    } else setField('subathon-max-end-local', '');
    setField('subathon-multiplier', cfg.multiplier > 1 ? cfg.multiplier : 2);
    setField('subathon-multiplier-mins', 60);
    updateLiveDisplay(cfg);
  }

  function readForm(base) {
    const cfg = { ...base };
    cfg.startDurationMs = hoursToMs(readNumber('subathon-start-hours', 4));
    cfg.subSecondsByTier = readTierMap('subathon-sub');
    cfg.resubSecondsByTier = readTierMap('subathon-resub');
    cfg.giftSubSecondsByTier = readTierMap('subathon-gift');
    cfg.giftSubSeconds = cfg.giftSubSecondsByTier['1000'];
    cfg.bitsPerChunk = readNumber('subathon-bits-per', 100);
    cfg.secondsPerBitsChunk = readNumber('subathon-bits-seconds', 30);
    cfg.bitsMinimumBits = readNumber('subathon-bits-min', 0);
    cfg.followSeconds = readNumber('subathon-follow-seconds', 30);
    cfg.raidSeconds = readNumber('subathon-raid-seconds', 120);
    cfg.eventsEnabled = {
      sub: $('subathon-ev-sub')?.checked !== false,
      resub: $('subathon-ev-resub')?.checked !== false,
      gift: $('subathon-ev-gift')?.checked !== false,
      bits: $('subathon-ev-bits')?.checked !== false,
      follow: !!$('subathon-ev-follow')?.checked,
      raid: !!$('subathon-ev-raid')?.checked,
    };
    const skinSel = $('subathon-skin-preset')?.value || 'default';
    cfg.skinPreset = skinSel === 'custom' ? 'custom' : skinSel;
    cfg.layoutStyle = $('subathon-layout-style')?.value || 'boxed';
    cfg.timeFormat = $('subathon-time-format')?.value || 'auto';
    cfg.labelText = $('subathon-label-text')?.value?.trim() || '';
    cfg.showLabel = !!$('subathon-show-label')?.checked;
    const fam = $('subathon-font-family')?.value?.trim() || 'Segoe UI, system-ui, sans-serif';
    cfg.fontFamily = fam.includes(',') ? `'${fam.split(',')[0].trim()}', ${fam.split(',').slice(1).join(',').trim()}` : `'${fam}', sans-serif`;
    cfg.fontSizePx = readNumber('subathon-font-size', 72);
    cfg.fontScale = readNumber('subathon-font-scale', 1);
    cfg.textColor = $('subathon-text-color')?.value || '#ffffff';
    cfg.accentColor = $('subathon-accent-color')?.value || '#9146ff';
    cfg.borderColor = $('subathon-border-color')?.value || cfg.accentColor;
    cfg.backgroundTransparent = !!$('subathon-bg-transparent')?.checked;
    cfg.backgroundColor = $('subathon-bg-color')?.value || '#0c1018';
    cfg.backgroundOpacity = readNumber('subathon-bg-opacity', 82);
    cfg.bumpColor = $('subathon-bump-color')?.value || cfg.accentColor;
    cfg.bumpAnimationStyle = $('subathon-bump-anim-style')?.value || 'float';
    cfg.bumpAnimation = !!$('subathon-bump-enabled')?.checked;
    cfg.addTimeSoundEnabled = !!$('subathon-sound-enabled')?.checked;
    cfg.addTimeSoundPath = $('subathon-sound-path')?.value?.trim() || '';
    cfg.addTimeSoundVolume = readNumber('subathon-sound-volume', 70) / 100;
    cfg.matchTheme = !!$('subathon-match-theme')?.checked;
    cfg.positionX = readNumber('subathon-pos-x', 50);
    cfg.positionY = readNumber('subathon-pos-y', 12);
    if ($('subathon-max-end-enabled')?.checked) {
      const raw = $('subathon-max-end-local')?.value;
      cfg.maxEndAtMs = raw ? new Date(raw).getTime() : 0;
    } else cfg.maxEndAtMs = 0;
    cfg.resolvedBackground = resolveBackgroundRgba(cfg);
    return cfg;
  }

  function buildPreviewPayload(cfg) {
    const ms = cfg.remainingMs != null ? cfg.remainingMs : cfg.startDurationMs;
    const goal = Math.max(1, cfg.startDurationMs || ms || 1);
    return {
      remainingMs: ms,
      formatted: formatMs(ms, cfg.timeFormat),
      progress: Math.min(1, ms / goal),
      timerState: cfg.timerState || 'idle',
      multiplier: cfg.multiplier || 1,
      multiplierActive: (cfg.multiplier || 1) > 1,
      config: cfg,
    };
  }

  function pushPreviewToFrame() {
    const frame = $('subathon-preview-frame');
    if (!frame?.contentWindow) return;
    const payload = buildPreviewPayload(state.config || readForm({}));
    try {
      frame.contentWindow.postMessage({ type: 'subathonPreview', payload }, '*');
    } catch (_) {
      /* cross-origin not expected */
    }
  }

  function fitPreview() {
    const viewport = document.querySelector('#subathon-panel-modal .subathon-preview-viewport');
    const stage = $('subathon-preview-stage');
    if (!viewport || !stage) return;
    const w = viewport.clientWidth;
    const h = viewport.clientHeight || (w > 0 ? (w * 9) / 16 : 0);
    if (w <= 0 || h <= 0) return;
    stage.style.transform = `scale(${Math.min(w / 1920, h / 1080)})`;
    stage.style.transformOrigin = '0 0';
  }

  function startPreviewPolling() {
    if (state.previewPoll) clearInterval(state.previewPoll);
    state.previewPoll = setInterval(() => pushPreviewToFrame(), 800);
  }

  function stopPreviewPolling() {
    if (state.previewPoll) clearInterval(state.previewPoll);
    state.previewPoll = null;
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
        setTimeout(pushPreviewToFrame, 80);
        setTimeout(pushPreviewToFrame, 400);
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
      el.textContent = formatMs(ms, cfg.timeFormat);
    }
    if (st && cfg) st.textContent = String(cfg.timerState || 'idle').toUpperCase();
  }

  function scheduleLiveOverlaySave() {
    clearTimeout(liveSaveTimer);
    liveSaveTimer = setTimeout(async () => {
      if (!api('saveSubathonConfig')) return;
      const merged = readForm(state.config || {});
      const res = await api('saveSubathonConfig')(merged);
      if (res?.config) state.config = res.config;
    }, 450);
  }

  function onAppearanceInput() {
    state.config = readForm(state.config || {});
    pushPreviewToFrame();
    scheduleLiveOverlaySave();
  }

  function applySkinPreset(key) {
    if (key === 'custom' || !SKIN_PRESETS[key]) return;
    const p = SKIN_PRESETS[key];
    Object.entries(p).forEach(([k, v]) => {
      if (k === 'fontFamily') setField('subathon-font-family', String(v).replace(/'/g, ''));
      else if (k === 'fontSizePx') setField('subathon-font-size', v);
      else if (k === 'textColor') setField('subathon-text-color', v);
      else if (k === 'accentColor') setField('subathon-accent-color', v);
      else if (k === 'borderColor') setField('subathon-border-color', v);
      else if (k === 'backgroundColor') setField('subathon-bg-color', v);
      else if (k === 'backgroundOpacity') setField('subathon-bg-opacity', v);
      else if (k === 'backgroundTransparent') setField('subathon-bg-transparent', v);
      else if (k === 'bumpColor') setField('subathon-bump-color', v);
      else if (k === 'layoutStyle') setField('subathon-layout-style', v);
      else if (k === 'labelText') setField('subathon-label-text', v);
    });
    onAppearanceInput();
  }

  async function browseSound() {
    if (!api('pickAudioFileForSounds')) return;
    const res = await api('pickAudioFileForSounds')();
    if (res && res.relativePath) {
      setField('subathon-sound-path', res.relativePath);
      onAppearanceInput();
    }
  }

  async function loadPanel() {
    if (!api('getSubathonConfig')) return;
    state.config = await api('getSubathonConfig')();
    populateForm(state.config);
    await refreshOverlayUrl();
    startPreviewPolling();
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
    stopPreviewPolling();
    $('subathon-panel-modal')?.classList.add('hidden');
  }

  function openPanel() {
    $('subathon-panel-modal')?.classList.remove('hidden');
    loadPanel();
    requestAnimationFrame(() => fitPreview());
  }

  function bind() {
    $('subathon-panel-close')?.addEventListener('click', closePanel);
    $('subathon-panel-backdrop')?.addEventListener('click', closePanel);
    $('subathon-save-btn')?.addEventListener('click', () => saveConfig());
    $('subathon-copy-url-btn')?.addEventListener('click', () => {
      const text = state.overlayUrl || $('subathon-overlay-url')?.textContent || '';
      navigator.clipboard?.writeText(text);
    });
    $('subathon-browse-sound')?.addEventListener('click', () => browseSound());
    $('subathon-skin-preset')?.addEventListener('change', (e) => applySkinPreset(e.target.value));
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
      runControl('simulate-event', { eventType: 'channel.cheer', event: { bits: 500 } }),
    );
    $('subathon-happy-hour-btn')?.addEventListener('click', async () => {
      await runControl('set-multiplier', {
        multiplier: readNumber('subathon-multiplier', 2),
        durationMinutes: readNumber('subathon-multiplier-mins', 60),
      });
    });
    $('subathon-match-theme')?.addEventListener('change', (e) => {
      if (!e.target.checked) return;
      const style = getComputedStyle(document.documentElement);
      setField('subathon-accent-color', style.getPropertyValue('--accent-primary').trim() || '#9146ff');
      setField('subathon-text-color', style.getPropertyValue('--text-primary').trim() || '#ffffff');
      setField('subathon-skin-preset', 'custom');
      onAppearanceInput();
    });

    const scroll = document.querySelector('#subathon-panel-modal .subathon-scroll');
    scroll?.addEventListener('input', (e) => {
      const id = e.target && e.target.id;
      const appearance =
        id &&
        (id.includes('color') ||
          id.includes('layout') ||
          id.includes('font') ||
          id.includes('label') ||
          id.includes('bump') ||
          id.includes('bg-') ||
          id.includes('sound') ||
          id.includes('pos-') ||
          id.includes('time-format') ||
          id.includes('skin-preset') ||
          id.includes('show-label'));
      if (appearance) onAppearanceInput();
      else {
        state.config = readForm(state.config || {});
        pushPreviewToFrame();
      }
    });
    scroll?.addEventListener('change', (e) => {
      if (e.target?.id === 'subathon-skin-preset') return;
      onAppearanceInput();
    });

    if (api('onSubathonStateChanged')) {
      api('onSubathonStateChanged')((data) => {
        if (data?.config) state.config = { ...state.config, ...data.config, ...data };
        else if (data) state.config = { ...(state.config || {}), ...data };
        updateLiveDisplay(state.config);
        pushPreviewToFrame();
      });
    }

    const previewViewport = document.querySelector('#subathon-panel-modal .subathon-preview-viewport');
    if (previewViewport && window.ResizeObserver) {
      const ro = new ResizeObserver(() => fitPreview());
      ro.observe(previewViewport);
    }
    window.addEventListener('resize', () => fitPreview());
  }

  document.addEventListener('DOMContentLoaded', () => {
    bind();
    $('menu-tools-subathon')?.addEventListener('click', (e) => {
      e.preventDefault();
      openPanel();
    });
  });

  async function applyRewardPatch(patch, mergedConfig) {
    if (!patch || typeof patch !== 'object') return;
    const base = mergedConfig || { ...(state.config || {}), ...patch };
    state.config = base;
    populateForm(base);
    pushPreviewToFrame();
  }

  window.vdSubathonPanel = {
    openPanel,
    closePanel,
    loadPanel,
    buildPreviewPayload,
    pushPreviewToFrame,
    applyRewardPatch,
    populateForm,
  };
})();