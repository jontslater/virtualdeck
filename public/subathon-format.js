/**
 * Client-side duration formatting (mirrors lib/subathon-config.js).
 */
(function () {
  'use strict';

  function formatDurationMs(ms, timeFormat) {
    const totalSec = Math.max(0, Math.ceil(Number(ms) / 1000));
    const h = Math.floor(totalSec / 3600);
    const m = Math.floor((totalSec % 3600) / 60);
    const s = totalSec % 60;
    const pad = (n) => String(n).padStart(2, '0');
    if (timeFormat === 'hms') return `${pad(h)}:${pad(m)}:${pad(s)}`;
    if (h > 0) return `${h}:${pad(m)}:${pad(s)}`;
    return `${m}:${pad(s)}`;
  }

  window.vdSubathonFormatDuration = formatDurationMs;
})();