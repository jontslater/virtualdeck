#!/usr/bin/env node
/**
 * Builds skins/christmas-neon.json — minimal dark neon Christmas theme.
 * Mirrors the Thanksgiving / seasonal layout selectors (PR #131 pattern).
 * Run: node scripts/build-christmas-neon-skin.js
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const OUT = path.join(ROOT, 'skins', 'christmas-neon.json');

const VOID = '#0A0E14';
const PANEL = '#111827';
const DEEP = '#0F1623';
const SLATE = '#1A2332';
const TEXT = '#F4F8FF';
const MIST = '#A8C7F0';
const ICE = '#7DD3FC';
const NEON_RED = '#FF2D55';
const NEON_GREEN = '#39FF88';
const FROST = '#E8F4FF';

function svgDataUrl(svg) {
  const compact = svg.replace(/\s+/g, ' ').trim();
  return `data:image/svg+xml;base64,${Buffer.from(compact).toString('base64')}`;
}

const frostTile = svgDataUrl(`
<svg xmlns="http://www.w3.org/2000/svg" width="120" height="120" viewBox="0 0 120 120">
  <rect width="120" height="120" fill="${PANEL}"/>
  <circle cx="18" cy="22" r="1.2" fill="${FROST}" opacity="0.35"/>
  <circle cx="54" cy="14" r="1" fill="${ICE}" opacity="0.28"/>
  <circle cx="96" cy="28" r="1.4" fill="${FROST}" opacity="0.32"/>
  <circle cx="32" cy="68" r="1.1" fill="${ICE}" opacity="0.25"/>
  <circle cx="78" cy="58" r="1.3" fill="${FROST}" opacity="0.3"/>
  <circle cx="12" cy="98" r="1" fill="${ICE}" opacity="0.22"/>
  <circle cx="104" cy="88" r="1.2" fill="${FROST}" opacity="0.28"/>
</svg>`);

const chatBgTile = svgDataUrl(`
<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96" viewBox="0 0 96 96">
  <rect width="96" height="96" fill="${DEEP}"/>
  <circle cx="24" cy="20" r="0.9" fill="${FROST}" opacity="0.2"/>
  <circle cx="72" cy="44" r="1" fill="${ICE}" opacity="0.18"/>
  <circle cx="40" cy="78" r="0.8" fill="${FROST}" opacity="0.16"/>
</svg>`);

const scrollbarThumb = svgDataUrl(`
<svg xmlns="http://www.w3.org/2000/svg" width="10" height="48" viewBox="0 0 10 48">
  <rect width="10" height="48" rx="5" fill="${SLATE}" stroke="${ICE}" stroke-width="0.75" opacity="0.95"/>
</svg>`);

const sliderThumb = svgDataUrl(`
<svg xmlns="http://www.w3.org/2000/svg" width="22" height="22" viewBox="0 0 22 22">
  <circle cx="11" cy="11" r="8" fill="${ICE}" stroke="${NEON_RED}" stroke-width="1.25"/>
  <circle cx="11" cy="11" r="4" fill="${VOID}" opacity="0.35"/>
</svg>`);

const snowCap = svgDataUrl(`
<svg xmlns="http://www.w3.org/2000/svg" width="1280" height="28" viewBox="0 0 1280 28">
  <path fill="${FROST}" opacity="0.22" d="M0,18 Q40,8 80,16 T160,14 T240,17 T320,12 T400,16 T480,13 T560,15 T640,11 T720,16 T800,12 T880,15 T960,13 T1040,16 T1120,12 T1200,15 T1280,14 L1280,28 L0,28 Z"/>
</svg>`);

const neonRedGlow =
  '0 0 10px rgba(255,45,85,0.55), 0 0 2px rgba(255,45,85,0.9), inset 0 0 14px rgba(255,45,85,0.06)';
const neonRedGlowHover =
  '0 0 16px rgba(255,45,85,0.75), 0 0 4px rgba(255,45,85,1), inset 0 0 18px rgba(255,45,85,0.1)';
const neonGreenGlow =
  '0 0 14px rgba(57,255,136,0.5), 0 0 3px rgba(57,255,136,0.95), inset 0 0 20px rgba(57,255,136,0.04)';

const overlayCss = [
  '.main-content::before{',
  'content:"";position:absolute;top:0;left:0;right:0;height:28px;pointer-events:none;z-index:2;',
  `background:url(${snowCap}) top center/1280px 28px no-repeat;`,
  '}',
  '.sound-card,.drag-toggle-btn,.page-btn,.queue-widget-btn,#twitch-chat-container,input[type="range"],.master-volume-control,.toggle-chat-btn{position:relative;z-index:6;}',
].join('');

const skin = {
  name: 'Christmas (Neon)',
  description:
    'Minimal dark holiday skin with neon glow: red deck button outlines, green Twitch chat frame, white and ice-blue text and frost accents.',
  version: '1.0.0',
  author: 'VirtualDeck Team',
  variables: {
    '--bg-primary': VOID,
    '--bg-secondary': PANEL,
    '--bg-tertiary': DEEP,
    '--bg-quaternary': SLATE,
    '--bg-quinary': '#0C1220',
    '--text-primary': TEXT,
    '--text-secondary': MIST,
    '--text-tertiary': ICE,
    '--text-quaternary': FROST,
    '--text-quinary': NEON_RED,
    '--border-primary': NEON_RED,
    '--border-secondary': NEON_GREEN,
    '--border-tertiary': ICE,
    '--border-quaternary': FROST,
    '--accent-primary': NEON_RED,
    '--accent-secondary': NEON_GREEN,
    '--accent-tertiary': ICE,
    '--accent-quaternary': FROST,
    '--hover-bg': SLATE,
    '--active-bg': DEEP,
    '--focus-bg': '#243044',
    '--shadow-color': 'rgba(125, 211, 252, 0.22)',
    '--shadow-hover': 'rgba(255, 45, 85, 0.45)',
    '--success-color': NEON_GREEN,
    '--warning-color': '#FFD166',
    '--error-color': NEON_RED,
    '--info-color': ICE,
    '--master-volume-track': '#243044',
    '--master-volume-thumb': ICE,
  },
  css: [
    overlayCss,
    `body{background:${VOID} !important;color:${TEXT} !important}`,
    `.app-menu-left{background:${DEEP} !important;border-bottom:1px solid rgba(125,211,252,0.25) !important;box-shadow:0 1px 0 rgba(57,255,136,0.08)}`,
    `.menu-button{color:${MIST} !important}`,
    `#twitch-chat-container{background:${DEEP} url(${chatBgTile}) repeat !important;border:2px solid ${NEON_GREEN} !important;border-radius:16px !important;box-shadow:${neonGreenGlow} !important;overflow:hidden}`,
    `#twitch-chat-container .chat-header{background:linear-gradient(180deg, rgba(57,255,136,0.12), rgba(15,22,35,0.95)) !important;min-height:46px;border:none !important;border-bottom:1px solid rgba(57,255,136,0.35) !important}`,
    `#twitch-chat-container .chat-title{color:${TEXT} !important;font-size:18px !important;font-weight:700 !important;text-shadow:0 0 12px rgba(125,211,252,0.35)}`,
    `#twitch-chat-container .toggle-chat-btn{background:${SLATE} !important;color:${TEXT} !important;border:1px solid rgba(125,211,252,0.45) !important;border-radius:8px;box-shadow:0 0 8px rgba(125,211,252,0.2)}`,
    `#twitch-chat-container .toggle-chat-btn:hover{background:${PANEL} !important;border-color:${ICE} !important}`,
    `#twitch-chat-container .toggle-chat-btn .material-icons{color:${ICE} !important;font-size:20px}`,
    `.status-indicator,.status-indicator.connected{background:${NEON_GREEN} !important;border:1px solid ${VOID} !important;box-shadow:0 0 8px rgba(57,255,136,0.6)}`,
    `.status-indicator.disconnected{background:${NEON_RED} !important;box-shadow:0 0 8px rgba(255,45,85,0.5)}`,
    `#twitch-chat-messages > div{color:${MIST} !important;background:rgba(17,24,39,0.72) !important;border:1px solid rgba(125,211,252,0.22) !important;border-radius:10px !important;margin:6px 4px !important;padding:6px 8px !important}`,
    `#twitch-chat-messages > div strong{color:${TEXT} !important;font-weight:700 !important}`,
    `#twitch-chat-messages .activity-message,#twitch-chat-messages div.activity-message,.chat-messages .activity-message{color:${TEXT} !important;background:rgba(36,48,68,0.85) !important;border:1px solid rgba(57,255,136,0.4) !important;border-radius:10px !important;padding:6px 8px !important;font-weight:600 !important}`,
    `.chat-messages::-webkit-scrollbar{width:10px}`,
    `.chat-messages::-webkit-scrollbar-track{background:${VOID};border-radius:6px}`,
    `.chat-messages::-webkit-scrollbar-thumb{background:url(${scrollbarThumb}) repeat-y center/100% auto;border-radius:6px}`,
    `.master-volume-label{color:${MIST} !important}`,
    `#twitch-stats-container .stat-label,#twitch-stats-container .stat-value{color:${TEXT} !important}`,
  ].join(' '),
  components: {
    '.app-menu-logo': {
      'max-height': '46px !important',
      'max-width': '150px !important',
      width: 'auto !important',
      'object-fit': 'contain !important',
      filter: 'brightness(1.05) drop-shadow(0 0 6px rgba(125,211,252,0.35))',
    },
    '#app-menu-left': {
      display: 'flex !important',
      'align-items': 'center !important',
      gap: '4px !important',
    },
    '.menu-button:hover': {
      background: `${SLATE} !important`,
      color: `${TEXT} !important`,
      'border-radius': '5px',
      'box-shadow': '0 0 10px rgba(125, 211, 252, 0.25)',
    },
    '.menu-button[aria-expanded="true"]': {
      background: `${SLATE} !important`,
      color: `${ICE} !important`,
      'border-radius': '5px',
    },
    '.hotkey-info': {
      background: `${DEEP} !important`,
      color: `${MIST} !important`,
      border: `1px solid rgba(125,211,252,0.2) !important`,
    },
    '.hotkey-help': { color: `${ICE} !important` },
    '.stat-item': {
      border: 'none !important',
      background: 'none !important',
    },
    '.stat-content': {
      background: `linear-gradient(165deg, ${PANEL}, ${DEEP}) !important`,
      'border-radius': '12px !important',
      padding: '10px 12px 8px !important',
      border: `1px solid rgba(125,211,252,0.35) !important`,
      'box-shadow': '0 0 12px rgba(125, 211, 252, 0.12) !important',
      'min-width': '72px !important',
    },
    '.stat-label': {
      color: `${MIST} !important`,
      'font-weight': '700 !important',
      'text-transform': 'uppercase',
      'letter-spacing': '0.06em',
      'font-size': '10px !important',
    },
    '.stat-value': {
      color: `${TEXT} !important`,
      'font-weight': '800 !important',
      'text-shadow': '0 0 10px rgba(125, 211, 252, 0.25)',
    },
    '.stat-toggle-button': {
      background: `${SLATE} !important`,
      border: `1px solid ${ICE} !important`,
      color: `${TEXT} !important`,
    },
    '#recent-activity-container, #recent-activity-container > div': {
      background: `${PANEL} !important`,
      border: `1px solid rgba(125,211,252,0.28) !important`,
      'border-radius': '10px !important',
    },
    '.recent-label': { color: `${ICE} !important` },
    '.recent-value': { color: `${TEXT} !important` },
    '.sound-controls': {
      background: `${DEEP} !important`,
      border: `1px solid rgba(125,211,252,0.22) !important`,
      'border-radius': '12px !important',
      overflow: 'visible !important',
      'padding-top': '10px !important',
      'padding-bottom': '10px !important',
      width: '100% !important',
      'max-width': '100% !important',
      'box-sizing': 'border-box !important',
    },
    '.master-volume-control': {
      overflow: 'visible !important',
      'align-items': 'center !important',
    },
    '#master-volume-input.master-volume-slider': {
      height: '8px !important',
      overflow: 'visible !important',
    },
    '.main-content': {
      position: 'relative !important',
      background: `linear-gradient(165deg, ${VOID} 0%, ${PANEL} 55%, ${DEEP} 100%) !important`,
      'border-radius': '16px !important',
      border: `1px solid rgba(125,211,252,0.18) !important`,
      'box-shadow': 'inset 0 0 40px rgba(0,0,0,0.35) !important',
      padding: '20px 16px 16px !important',
      'min-height': '340px !important',
      overflow: 'visible !important',
    },
    '#sound-grid': {
      'justify-content': 'flex-start !important',
      'justify-items': 'start !important',
      'align-content': 'start !important',
      'z-index': '3 !important',
      width: '100% !important',
      'max-width': '100% !important',
    },
    '.queue-control-widget': {
      position: 'fixed !important',
      background: `${PANEL} !important`,
      border: `1px solid rgba(125,211,252,0.35) !important`,
      'border-radius': '14px !important',
      'box-shadow': '0 0 16px rgba(125, 211, 252, 0.15) !important',
      overflow: 'visible !important',
      padding: '12px 12px 14px !important',
    },
    '.queue-widget-header': {
      overflow: 'visible !important',
      'min-height': '28px !important',
      'padding-top': '2px !important',
    },
    '.queue-widget-title': {
      color: `${ICE} !important`,
    },
    '.queue-widget-status': {
      background: `${SLATE} !important`,
      color: `${TEXT} !important`,
    },
    '.queue-widget-btn': {
      background: `${SLATE} !important`,
      color: `${TEXT} !important`,
      border: `1px solid rgba(125,211,252,0.4) !important`,
    },
    '.page-btn': {
      background: `${SLATE} !important`,
      color: `${TEXT} !important`,
      border: `1px solid rgba(125,211,252,0.4) !important`,
    },
    '.pagination-indicator': { color: `${ICE} !important` },
    '.drag-toggle-btn': {
      border: `1px solid rgba(125,211,252,0.45) !important`,
      background: `${SLATE} !important`,
      color: `${TEXT} !important`,
      'font-weight': '700 !important',
    },
    '.drag-toggle-btn.unlocked': {
      background: `${DEEP} !important`,
      color: `${NEON_GREEN} !important`,
      'border-color': `${NEON_GREEN} !important`,
      'box-shadow': '0 0 10px rgba(57,255,136,0.35)',
    },
    '.drag-status': {
      color: `${MIST} !important`,
      'font-weight': '600 !important',
    },
    '.add-card': {
      background: `${SLATE} !important`,
      border: `1px dashed ${NEON_RED} !important`,
      color: `${ICE} !important`,
      'box-shadow': neonRedGlow,
    },
    '.sound-card': {
      background: `linear-gradient(160deg, ${PANEL}, ${DEEP}) !important`,
      border: `2px solid ${NEON_RED} !important`,
      'border-radius': '12px !important',
      'box-shadow': `${neonRedGlow} !important`,
      display: 'flex !important',
      'flex-direction': 'column !important',
      'align-items': 'center !important',
      'justify-content': 'center !important',
      padding: '8px 6px !important',
      'min-height': 'var(--card-size) !important',
      'box-sizing': 'border-box !important',
      transition: 'box-shadow 140ms ease, border-color 140ms ease, transform 140ms ease',
    },
    '.sound-card:hover': {
      background: `${SLATE} !important`,
      'box-shadow': `${neonRedGlowHover} !important`,
      transform: 'translateY(-1px)',
    },
    '.sound-card:active': {
      transform: 'translateY(0)',
      'box-shadow': '0 0 8px rgba(255,45,85,0.45), inset 0 0 12px rgba(255,45,85,0.12) !important',
    },
    '.delete-x-button': {
      background: `${NEON_RED} !important`,
      color: `${TEXT} !important`,
    },
    '.edit-button': {
      background: `${SLATE} !important`,
      color: `${ICE} !important`,
      border: `1px solid rgba(125,211,252,0.35) !important`,
    },
    '.sound-type': {
      color: `${MIST} !important`,
    },
    '.sound-name': {
      color: `${TEXT} !important`,
      'font-weight': '700 !important',
      'text-align': 'center !important',
      background: 'transparent !important',
      border: 'none !important',
      'max-width': '100% !important',
      padding: '0 4px !important',
      'line-height': '1.25 !important',
    },
    '.sound-hotkey': {
      color: `${VOID} !important`,
      background: `${ICE} !important`,
      border: `1px solid ${NEON_RED} !important`,
      'font-size': '10px !important',
      'font-weight': '800 !important',
      padding: '3px 8px !important',
      'border-radius': '6px !important',
      display: 'inline-block !important',
      visibility: 'visible !important',
      opacity: '1 !important',
      'margin-top': '4px !important',
      'box-shadow': '0 0 8px rgba(125, 211, 252, 0.35)',
    },
    '#twitch-stats-container': {
      background: `url(${frostTile}) repeat, linear-gradient(165deg, ${DEEP}, ${PANEL}) !important`,
      border: `1px solid rgba(125,211,252,0.28) !important`,
      'border-radius': '14px !important',
      padding: '10px 12px 12px !important',
      width: '100% !important',
      'max-width': '100% !important',
      'box-sizing': 'border-box !important',
    },
    '.stats-grid': { width: '100% !important' },
    '.chat-messages': {
      background: `${DEEP} !important`,
      color: `${MIST} !important`,
    },
    '.activity-message,.chat-messages .activity-message,#twitch-chat-messages .activity-message': {
      color: `${TEXT} !important`,
      background: 'rgba(36,48,68,0.85) !important',
      border: `1px solid rgba(57,255,136,0.4) !important`,
      'border-radius': '10px !important',
      padding: '6px 8px !important',
      'font-weight': '600 !important',
      display: 'block !important',
    },
    '.status-indicator.disconnected': {
      background: `${NEON_RED} !important`,
      border: `1px solid ${VOID} !important`,
    },
    body: {
      background: `${VOID} !important`,
      color: `${TEXT} !important`,
    },
    '.selection-option': {
      background: `${PANEL} !important`,
      border: `1px solid rgba(125,211,252,0.3) !important`,
    },
    '.modal-content': {
      background: `${PANEL} !important`,
      color: `${TEXT} !important`,
      border: `1px solid ${ICE} !important`,
      'box-shadow': '0 0 24px rgba(125, 211, 252, 0.18)',
    },
    '.option-description': { color: `${MIST} !important` },
    '.option-title': { color: `${ICE} !important` },
    '#volume-value': { color: `${ICE} !important` },
    '#volume-input[type=\'range\']': {
      '-webkit-appearance': 'none !important',
      appearance: 'none !important',
      background: 'var(--master-volume-track) !important',
      'border-radius': '5px !important',
    },
    '#master-volume-input[type=\'range\']': {
      '-webkit-appearance': 'none !important',
      appearance: 'none !important',
      background: 'var(--master-volume-track) !important',
      'border-radius': '5px !important',
    },
    'input[type=\'range\']::-webkit-slider-thumb': {
      appearance: 'none !important',
      width: '22px !important',
      height: '22px !important',
      background: `url(${sliderThumb}) no-repeat center / contain`,
      border: 'none !important',
      'box-shadow': '0 0 8px rgba(125, 211, 252, 0.45) !important',
    },
    'input[type=\'range\']::-moz-range-thumb': {
      appearance: 'none !important',
      width: '22px !important',
      height: '22px !important',
      background: `url(${sliderThumb}) no-repeat center / contain`,
      border: 'none !important',
    },
    '#master-volume-input[type=\'range\']::-webkit-slider-thumb': {
      width: '14px !important',
      height: '14px !important',
      'margin-top': '-3px !important',
      background: `${ICE} !important`,
      'background-image': 'none !important',
      'border-radius': '50% !important',
      border: `2px solid ${NEON_RED} !important`,
      'box-shadow': '0 0 8px rgba(125, 211, 252, 0.5)',
    },
    '#master-volume-input[type=\'range\']::-moz-range-thumb': {
      width: '14px !important',
      height: '14px !important',
      background: `${ICE} !important`,
      'background-image': 'none !important',
      'border-radius': '50% !important',
      border: `2px solid ${NEON_RED} !important`,
    },
  },
};

fs.writeFileSync(OUT, `${JSON.stringify(skin, null, 2)}\n`);
console.log('Wrote', OUT);