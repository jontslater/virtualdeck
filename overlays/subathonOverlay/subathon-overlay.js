/* global window, document */
(function () {
  'use strict';

  let ws = null;
  let reconnectTimeout = null;
  let currentConfig = {};
  let bumpTimer = null;
  const RING_R = 88;
  const RING_C = 2 * Math.PI * RING_R;

  function wsUrl() {
    const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
    return `${proto}//${location.host}`;
  }

  function connectWebSocket() {
    try {
      ws = new WebSocket(wsUrl());
      ws.onopen = () => ws.send(JSON.stringify({ type: 'ping' }));
      ws.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data);
          if (data.type === 'subathonUpdate') updateSubathon(data.data);
          if (data.type === 'subathonPlaySound') playSound(data.data);
        } catch (err) {
          console.error('Subathon WS parse error', err);
        }
      };
      ws.onclose = () => {
        reconnectTimeout = setTimeout(connectWebSocket, 3000);
      };
    } catch (e) {
      reconnectTimeout = setTimeout(connectWebSocket, 3000);
    }
  }

  function playSound(data) {
    if (!data || !data.path) return;
    const vol = typeof data.volume === 'number' ? data.volume : 0.7;
    const src = data.path.startsWith('http') ? data.path : `${location.origin}/media/${encodeURIComponent(data.path)}`;
    const audio = new Audio(src);
    audio.volume = Math.min(1, Math.max(0, vol));
    audio.play().catch(() => {});
  }

  function resolvedBackground(cfg) {
    if (cfg.resolvedBackground) return cfg.resolvedBackground;
    if (cfg.backgroundTransparent) return 'transparent';
    return cfg.backgroundColor || 'rgba(12, 16, 24, 0.82)';
  }

  function fitStage() {
    const stage = document.getElementById('subathon-stage');
    if (!stage) return;
    const sx = window.innerWidth / 1920;
    const sy = window.innerHeight / 1080;
    const s = Math.min(sx, sy) || 1;
    stage.style.transform = `translate(-50%, -50%) scale(${s})`;
  }

  function applyLayout() {
    const root = document.getElementById('subathon-root');
    const plate = document.getElementById('subathon-plate');
    const label = document.getElementById('subathon-label');
    const time = document.getElementById('subathon-time');
    const ring = document.getElementById('subathon-progress-ring');
    if (!root || !plate) return;

    // Default near vertical center so the timer is not clipped at the top of common OBS sizes.
    root.style.left = `${currentConfig.positionX ?? 50}%`;
    root.style.top = `${currentConfig.positionY ?? 50}%`;

    const layout = currentConfig.layoutStyle || 'boxed';
    plate.className = `subathon-plate layout-${layout}`;
    const scale = currentConfig.fontScale || 1;
    const baseSize = currentConfig.fontSizePx || 72;
    const fontPx = Math.round(baseSize * scale);
    if (time) {
      time.style.fontSize = `${fontPx}px`;
      time.style.fontFamily = currentConfig.fontFamily || "'Segoe UI', system-ui, sans-serif";
    }
    if (label) label.style.fontFamily = currentConfig.fontFamily || "'Segoe UI', system-ui, sans-serif";

    const text = currentConfig.textColor || '#ffffff';
    const accent = currentConfig.accentColor || '#9146ff';
    const border = currentConfig.borderColor || accent;
    document.documentElement.style.setProperty('--subathon-accent', accent);

    plate.style.background = resolvedBackground(currentConfig);
    plate.style.border =
      layout === 'minimal' ? 'none' : `2px solid ${border}`;
    plate.style.boxShadow =
      layout === 'minimal' ? 'none' : '0 8px 32px rgba(0,0,0,0.5)';

    if (label) {
      label.style.color = text;
      label.style.display = currentConfig.showLabel === false ? 'none' : 'block';
      label.textContent = currentConfig.labelText || 'SUBATHON';
    }
    if (time) time.style.color = text;
    const stateEl = document.getElementById('subathon-state');
    if (stateEl) stateEl.style.color = text;
    const bump = document.getElementById('subathon-bump');
    if (bump) bump.style.color = currentConfig.bumpColor || accent;

    if (ring) {
      const showRing = layout === 'progress-ring';
      ring.classList.toggle('hidden', !showRing);
      const prog = ring.querySelector('.subathon-ring-progress');
      if (prog) prog.style.stroke = accent;
    }
  }

  function updateProgressRing(progress) {
    const ring = document.getElementById('subathon-progress-ring');
    const prog = ring && ring.querySelector('.subathon-ring-progress');
    if (!prog) return;
    const p = Math.min(1, Math.max(0, Number(progress) || 0));
    prog.style.strokeDasharray = `${RING_C}`;
    prog.style.strokeDashoffset = `${RING_C * (1 - p)}`;
  }

  function showBump(label) {
    if (currentConfig.bumpAnimation === false) return;
    const bump = document.getElementById('subathon-bump');
    if (!bump || !label) return;
    const anim = currentConfig.bumpAnimationStyle || 'float';
    bump.textContent = label;
    bump.className = 'subathon-bump';
    void bump.offsetWidth;
    bump.classList.add('show', `anim-${anim}`);
    if (bumpTimer) clearTimeout(bumpTimer);
    bumpTimer = setTimeout(() => {
      bump.classList.remove('show', `anim-${anim}`);
    }, anim === 'pop' ? 1200 : 1600);
  }

  function updateSubathon(data) {
    if (data.config) currentConfig = { ...currentConfig, ...data.config };
    applyLayout();
  updateProgressRing(data.progress);
    const timeEl = document.getElementById('subathon-time');
    const stateEl = document.getElementById('subathon-state');
    if (timeEl) {
      timeEl.textContent = data.formatted || '0:00';
      timeEl.classList.toggle('paused-pulse', data.timerState === 'paused');
    }
    if (stateEl) {
      let status = '';
      if (data.timerState === 'paused') status = 'PAUSED';
      else if (data.timerState === 'idle') status = 'READY';
      else if (data.multiplierActive) status = `${data.multiplier}x BONUS`;
      stateEl.textContent = status;
    }
    if (data.addedLabel && currentConfig.bumpAnimation !== false) showBump(data.addedLabel);
    else if (data.addedSeconds > 0 && currentConfig.bumpAnimation !== false) showBump(`+${data.addedSeconds}s`);
  }

  function isPreviewMode() {
    return /[?&]preview=1/.test(location.search);
  }

  function previewBootstrap() {
    updateSubathon({
      remainingMs: 4 * 60 * 60 * 1000,
      formatted: '04:00:00',
      progress: 1,
      timerState: 'running',
      multiplier: 1,
      multiplierActive: false,
      config: {
        layoutStyle: 'boxed',
        labelText: 'SUBATHON',
        showLabel: true,
        textColor: '#ffffff',
        accentColor: '#9146ff',
        borderColor: '#9146ff',
        backgroundColor: '#0c1018',
        backgroundOpacity: 82,
        fontSizePx: 72,
        fontScale: 1,
        bumpColor: '#9146ff',
        bumpAnimation: true,
        resolvedBackground: 'rgba(12, 16, 24, 0.82)',
      },
    });
  }

  window.addEventListener('message', (event) => {
    if (event.data && event.data.type === 'subathonPreview' && event.data.payload) {
      updateSubathon(event.data.payload);
    }
  });

  window.__subathonDemoUpdate = (data) => updateSubathon(data);

  window.addEventListener('resize', fitStage);
  fitStage();

  if (isPreviewMode()) {
    document.documentElement.classList.add('subathon-embed-preview');
    previewBootstrap();
  } else {
    connectWebSocket();
    applyLayout();
  }
})();