/** Shared Chat Games overlay style ids (portable beyond Veedries branding). */
(function (root) {
  const CHAT_OVERLAY_STYLES = [
    { id: 'clean', label: 'Clean', description: 'Hard-edged panels, accent outline, emblem header' },
    { id: 'cards', label: 'Platform Cards', description: 'Dark glass cards with per-platform accents' },
    { id: 'glow', label: 'Minimal Glow', description: 'Transparent text-only chat for OBS scenes' },
    { id: 'arcade', label: 'Arcade Neon', description: 'Bold HUD, rankings, victory banner' },
    { id: 'cozy', label: 'Cozy Corner', description: 'Warm cream panels and rounded bubbles' },
  ];
  const DEFAULT_CHAT_OVERLAY_STYLE = 'clean';
  function normalizeChatOverlayStyle(raw) {
    const id = String(raw || '').toLowerCase().trim();
    return CHAT_OVERLAY_STYLES.some((s) => s.id === id) ? id : DEFAULT_CHAT_OVERLAY_STYLE;
  }
  function styleQueryParam(style) {
    return `style=${encodeURIComponent(normalizeChatOverlayStyle(style))}`;
  }
  const api = { CHAT_OVERLAY_STYLES, DEFAULT_CHAT_OVERLAY_STYLE, normalizeChatOverlayStyle, styleQueryParam };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.CHAT_OVERLAY_STYLES = CHAT_OVERLAY_STYLES;
  root.DEFAULT_CHAT_OVERLAY_STYLE = DEFAULT_CHAT_OVERLAY_STYLE;
  root.normalizeChatOverlayStyle = normalizeChatOverlayStyle;
  root.styleQueryParam = styleQueryParam;
})(typeof globalThis !== 'undefined' ? globalThis : this);
