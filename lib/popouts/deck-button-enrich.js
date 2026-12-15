const { iconDataUrl } = require('../deck-icon-catalog');

function typeLabel(type) {
  switch (type) {
    case 'meld-scene':
      return 'Meld';
    case 'twitch-clip':
      return 'Clip';
    case 'post-socials':
      return 'Socials';
    case 'run-ad':
      return 'Ad';
    case 'speak-tts':
      return 'TTS';
    default:
      return type || 'sound';
  }
}

function svgTypeIcon(type) {
  const specs = {
    'meld-scene': { fill: '#5b8def', text: 'Meld', fontSize: 13 },
    'twitch-clip': { fill: '#9146FF', text: 'Clip', fontSize: 11 },
    'post-socials': { fill: '#1da1f2', text: 'Social', fontSize: 10 },
    'run-ad': { fill: '#e91916', text: 'Ad', fontSize: 11 },
    'speak-tts': { fill: '#7c4dff', text: 'TTS', fontSize: 10 },
  };
  const spec = specs[type];
  if (!spec) return null;
  return (
    'data:image/svg+xml;charset=utf-8,' +
    encodeURIComponent(
      `<svg xmlns="http://www.w3.org/2000/svg" width="48" height="48" viewBox="0 0 48 48"><rect width="48" height="48" rx="10" fill="${spec.fill}"/><text x="24" y="30" font-size="${spec.fontSize}" text-anchor="middle" fill="white">${spec.text}</text></svg>`,
    )
  );
}

function resolveDeckIconFromProfile(button) {
  const d = button && button.deckIcon;
  if (!d || d.source === 'auto') return null;
  if (d.source === 'upload' && d.dataUrl) return d.dataUrl;
  if (d.source === 'library' && d.id) return iconDataUrl(d.id);
  return null;
}

async function enrichButtonForPopout(button, { getAppIcon } = {}) {
  const base = {
    id: button.id,
    label: button.name || button.label || button.id,
    type: button.type,
    hotkey: button.hotkey && String(button.hotkey).trim() ? String(button.hotkey).trim() : '',
    typeLabel: typeLabel(button.type),
    pathMissing: !!button.pathMissing,
  };
  let iconUrl = resolveDeckIconFromProfile(button);
  if (!iconUrl) iconUrl = svgTypeIcon(button.type);
  if (!iconUrl && button.type === 'app' && button.src && typeof getAppIcon === 'function') {
    try {
      iconUrl = (await getAppIcon(button.src)) || null;
    } catch {
      iconUrl = null;
    }
  }
  if (iconUrl) base.iconUrl = iconUrl;
  return base;
}

module.exports = {
  enrichButtonForPopout,
  typeLabel,
};