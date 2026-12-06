/* global window, document */
(function () {
  'use strict';

  let ws = null;
  let reconnectTimeout = null;
  let currentConfig = {};
  let bumpTimer = null;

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

  function applyLayout() {
    const root = document.getElementById('subathon-root');
    const plate = document.getElementById('subathon-plate');
    const label = document.getElementById('subathon-label');
    const time = document.getElementById('subathon-time');
    if (!root || !plate) return;
    root.style.left = `${currentConfig.positionX ?? 50}%`;
    root.style.top = `${currentConfig.positionY ?? 12}%`;
    const scale = currentConfig.fontScale || 1;
    if (time) time.style.fontSize = `${Math.round(72 * scale)}px`;
    const text = currentConfig.textColor || '#ffffff';
    const accent = currentConfig.accentColor || '#9146ff';
    const bg = currentConfig.backgroundColor || 'rgba(12, 16, 24, 0.82)';
    plate.style.background = bg;
    plate.style.border = `2px solid ${accent}`;
    if (label) {
      label.style.color = text;
      label.style.display = currentConfig.showLabel === false ? 'none' : 'block';
      label.textContent = currentConfig.labelText || 'SUBATHON';
    }
    if (time) time.style.color = text;
    const stateEl = document.getElementById('subathon-state');
    if (stateEl) stateEl.style.color = text;
    const bump = document.getElementById('subathon-bump');
    if (bump) bump.style.color = accent;
  }

  function showBump(label) {
    const bump = document.getElementById('subathon-bump');
    if (!bump || !label) return;
    bump.textContent = label;
    bump.classList.remove('show');
    void bump.offsetWidth;
    bump.classList.add('show');
    if (bumpTimer) clearTimeout(bumpTimer);
    bumpTimer = setTimeout(() => bump.classList.remove('show'), 1600);
  }

  function updateSubathon(data) {
    if (data.config) currentConfig = { ...currentConfig, ...data.config };
    applyLayout();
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
    if (data.addedLabel) showBump(data.addedLabel);
    else if (data.addedSeconds > 0) showBump(`+${data.addedSeconds}s`);
  }

  function isPreviewMode() {
    return /[?&]preview=1/.test(location.search);
  }

  window.addEventListener('message', (event) => {
    if (event.data && event.data.type === 'subathonPreview' && event.data.payload) {
      updateSubathon(event.data.payload);
    }
  });

  window.__subathonDemoUpdate = (data) => updateSubathon(data);

  if (document.documentElement.classList.contains('subathon-embed-preview') || isPreviewMode()) {
    document.documentElement.classList.add('subathon-embed-preview');
  } else {
    connectWebSocket();
  }
  applyLayout();
})();