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
  /** Overridable colors: --cg-<token> in each stylesheet, ?<token>=rrggbb in the URL. */
  const CHAT_OVERLAY_COLOR_TOKENS = ['accent', 'highlight', 'panel', 'header', 'success', 'twitch', 'tiktok', 'youtube'];
  function normalizeChatOverlayColors(raw) {
    const out = {};
    if (!raw || typeof raw !== 'object') return out;
    for (const k of CHAT_OVERLAY_COLOR_TOKENS) {
      const hex = String(raw[k] || '').replace(/^#/, '');
      if (/^[0-9a-f]{6}$/i.test(hex)) out[k] = `#${hex.toLowerCase()}`;
    }
    return out;
  }
  const api = { CHAT_OVERLAY_COLOR_TOKENS, normalizeChatOverlayColors, CHAT_OVERLAY_STYLES, DEFAULT_CHAT_OVERLAY_STYLE, normalizeChatOverlayStyle, styleQueryParam };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.ChatOverlayStyles = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
