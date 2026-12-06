/**
 * Overlay look presets (including VirtualDeck skin–inspired bundles).
 */

const SUBATHON_LAYOUT_PRESETS = Object.freeze(['boxed', 'minimal', 'neon', 'progress-ring']);

const SUBATHON_SKIN_PRESETS = Object.freeze({
  default: {
    skinPreset: 'default',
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
    bumpAnimation: true,
    showLabel: true,
    labelText: 'SUBATHON',
  },
  'christmas-neon': {
    skinPreset: 'christmas-neon',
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
    bumpAnimation: true,
    showLabel: true,
    labelText: 'HOLIDAY SUBATHON',
  },
});

function applySubathonSkinPreset(presetKey, baseConfig = {}) {
  const key = presetKey && SUBATHON_SKIN_PRESETS[presetKey] ? presetKey : 'default';
  const preset = SUBATHON_SKIN_PRESETS[key];
  return migrateSubathonAppearance({ ...baseConfig, ...preset });
}

function hexToRgb(hex) {
  if (!hex || typeof hex !== 'string') return null;
  let h = hex.trim().replace('#', '');
  if (h.length === 3) h = h.split('').map((c) => c + c).join('');
  if (h.length < 6) return null;
  h = h.slice(0, 6);
  return {
    r: parseInt(h.slice(0, 2), 16),
    g: parseInt(h.slice(2, 4), 16),
    b: parseInt(h.slice(4, 6), 16),
  };
}

function resolveSubathonBackgroundRgba(config) {
  if (config.backgroundTransparent) return 'transparent';
  const rgb = hexToRgb(config.backgroundColor || '#0c1018');
  const op = Math.max(0, Math.min(100, Number(config.backgroundOpacity ?? 82))) / 100;
  if (!rgb) return `rgba(12, 16, 24, ${op.toFixed(2)})`;
  return `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, ${op.toFixed(2)})`;
}

function migrateSubathonAppearance(cfg) {
  const next = { ...cfg };
  if (!SUBATHON_LAYOUT_PRESETS.includes(next.layoutStyle)) next.layoutStyle = 'boxed';
  if (!next.fontFamily) next.fontFamily = "'Segoe UI', system-ui, sans-serif";
  next.fontSizePx = Math.max(24, Math.min(160, Number(next.fontSizePx) || 72));
  if (!next.borderColor && next.accentColor) next.borderColor = next.accentColor;
  if (!next.bumpColor && next.accentColor) next.bumpColor = next.accentColor;
  if (next.bumpAnimation === undefined) next.bumpAnimation = true;
  if (!next.timeFormat || !['auto', 'hms'].includes(next.timeFormat)) next.timeFormat = 'auto';
  if (!next.bumpAnimationStyle || !['float', 'pop', 'slide'].includes(next.bumpAnimationStyle)) {
    next.bumpAnimationStyle = 'float';
  }
  next.backgroundOpacity = Math.max(0, Math.min(100, Number(next.backgroundOpacity ?? 82)));
  return next;
}

module.exports = {
  SUBATHON_LAYOUT_PRESETS,
  SUBATHON_SKIN_PRESETS,
  applySubathonSkinPreset,
  resolveSubathonBackgroundRgba,
  migrateSubathonAppearance,
};