/**
 * Preset placements for webcam / scene sources on the program canvas.
 */

const PRESET_IDS = [
  'full',
  'top-left',
  'top-right',
  'bottom-left',
  'bottom-right',
  'show',
  'hide',
];

const PIP_WIDTH_RATIO = 0.22;
const MARGIN_PX = 24;

function normalizePreset(raw) {
  const s = String(raw || '')
    .trim()
    .toLowerCase()
    .replace(/_/g, '-')
    .replace(/\s+/g, '-');
  const aliases = {
    fullscreen: 'full',
    'full-cam': 'full',
    'full-camera': 'full',
    'full-screen': 'full',
    'picture-in-picture': 'top-right',
    pip: 'top-right',
    topleft: 'top-left',
    topright: 'top-right',
    bottomleft: 'bottom-left',
    bottomright: 'bottom-right',
  };
  const id = aliases[s] || s;
  return PRESET_IDS.includes(id) ? id : null;
}

/**
 * Meld layers use pixel x/y/width/height on the scene canvas.
 * @param {string} preset
 * @param {number} canvasW
 * @param {number} canvasH
 */
function meldLayoutForPreset(preset, canvasW, canvasH) {
  const W = Math.max(1, Math.round(canvasW || 1920));
  const H = Math.max(1, Math.round(canvasH || 1080));
  const pipW = Math.round(W * PIP_WIDTH_RATIO);
  const pipH = Math.round(pipW * (9 / 16));
  const m = MARGIN_PX;

  switch (preset) {
    case 'full':
      return { visible: true, x: 0, y: 0, width: W, height: H };
    case 'top-left':
      return { visible: true, x: m, y: m, width: pipW, height: pipH };
    case 'top-right':
      return { visible: true, x: W - pipW - m, y: m, width: pipW, height: pipH };
    case 'bottom-left':
      return { visible: true, x: m, y: H - pipH - m, width: pipW, height: pipH };
    case 'bottom-right':
      return { visible: true, x: W - pipW - m, y: H - pipH - m, width: pipW, height: pipH };
    case 'show':
      return { visible: true };
    case 'hide':
      return { visible: false };
    default:
      return null;
  }
}

/**
 * Build OBS obs-websocket sceneItemTransform from a preset.
 * @param {string} preset
 * @param {{ baseWidth: number, baseHeight: number }} canvas
 * @param {object} [current] existing transform from GetSceneItemTransform
 */
function obsTransformForPreset(preset, canvas, current) {
  const baseW = Math.max(1, canvas.baseWidth || 1920);
  const baseH = Math.max(1, canvas.baseHeight || 1080);
  const cur = current || {};
  const srcW = Math.max(1, Number(cur.sourceWidth || cur.width || 640));
  const srcH = Math.max(1, Number(cur.sourceHeight || cur.height || 360));
  const scaleX = Number(cur.scaleX || 1);
  const scaleY = Number(cur.scaleY || 1);
  const itemW = Math.max(1, srcW * scaleX);
  const itemH = Math.max(1, srcH * scaleY);

  const pipW = baseW * PIP_WIDTH_RATIO;
  const pipH = pipW * (9 / 16);
  const m = MARGIN_PX;

  const scaleToSize = (tw, th) => ({
    scaleX: tw / srcW,
    scaleY: th / srcH,
    positionX: cur.positionX,
    positionY: cur.positionY,
  });

  if (preset === 'hide') {
    return { enabled: false };
  }
  if (preset === 'show') {
    return { enabled: true };
  }

  let positionX = 0;
  let positionY = 0;
  let targetW = itemW;
  let targetH = itemH;

  switch (preset) {
    case 'full':
      targetW = baseW;
      targetH = baseH;
      positionX = 0;
      positionY = 0;
      break;
    case 'top-left':
      targetW = pipW;
      targetH = pipH;
      positionX = m;
      positionY = m;
      break;
    case 'top-right':
      targetW = pipW;
      targetH = pipH;
      positionX = baseW - pipW - m;
      positionY = m;
      break;
    case 'bottom-left':
      targetW = pipW;
      targetH = pipH;
      positionX = m;
      positionY = baseH - pipH - m;
      break;
    case 'bottom-right':
      targetW = pipW;
      targetH = pipH;
      positionX = baseW - pipW - m;
      positionY = baseH - pipH - m;
      break;
    default:
      return null;
  }

  return {
    enabled: true,
    positionX,
    positionY,
    alignment: 0,
    boundsType: 0,
    boundsWidth: 0,
    boundsHeight: 0,
    cropTop: 0,
    cropRight: 0,
    cropBottom: 0,
    cropLeft: 0,
    scaleX: targetW / srcW,
    scaleY: targetH / srcH,
    rotation: Number(cur.rotation || 0),
  };
}

/**
 * Streamlabs setTransform partial object.
 */
function streamlabsTransformForPreset(preset, canvas, current) {
  const baseW = Math.max(1, canvas.baseWidth || 1920);
  const baseH = Math.max(1, canvas.baseHeight || 1080);
  const obs = obsTransformForPreset(preset, { baseWidth: baseW, baseHeight: baseH }, current);
  if (!obs) return null;
  if (preset === 'hide') return { visible: false };
  if (preset === 'show') return { visible: true };
  return {
    visible: true,
    transform: {
      position: { x: obs.positionX, y: obs.positionY },
      scale: { x: obs.scaleX, y: obs.scaleY },
      rotation: obs.rotation || 0,
    },
  };
}

function parsePlacementFromUtterance(text) {
  const n = String(text || '').toLowerCase();
  if (/\b(hide|turn off)\b/.test(n) && /\b(cam|camera|webcam|face)\b/.test(n)) return 'hide';
  if (/\b(show|unhide|turn on)\b/.test(n) && /\b(cam|camera|webcam|face)\b/.test(n)) return 'show';
  if (/\bfull\b/.test(n) && /\b(cam|camera|webcam|face)\b/.test(n)) return 'full';
  if (/\btop\s*left\b/.test(n) || /\bupper\s*left\b/.test(n)) return 'top-left';
  if (/\btop\s*right\b/.test(n) || /\bupper\s*right\b/.test(n)) return 'top-right';
  if (/\bbottom\s*left\b/.test(n) || /\blower\s*left\b/.test(n)) return 'bottom-left';
  if (/\bbottom\s*right\b/.test(n) || /\blower\s*right\b/.test(n)) return 'bottom-right';
  if (/\bdrag\b/.test(n) && /\bbottom\s*left\b/.test(n)) return 'bottom-left';
  if (/\bdrag\b/.test(n) && /\bbottom\s*right\b/.test(n)) return 'bottom-right';
  if (/\bback\b/.test(n) && /\btop\s*left\b/.test(n)) return 'top-left';
  if (/\bput\s+me\b/.test(n) && /\bfull\b/.test(n)) return 'full';
  return null;
}

module.exports = {
  PRESET_IDS,
  normalizePreset,
  meldLayoutForPreset,
  obsTransformForPreset,
  streamlabsTransformForPreset,
  parsePlacementFromUtterance,
};