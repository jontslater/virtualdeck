#!/usr/bin/env node
/**
 * Builds skins/christmas-neon.json — minimal dark neon Christmas theme.
 * Visual-only seasonal skin (colors, borders, glow, decoration). Does not override app layout.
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

const snowTileA = svgDataUrl(`
<svg xmlns="http://www.w3.org/2000/svg" width="180" height="180" viewBox="0 0 180 180">
  <circle cx="24" cy="28" r="1.15" fill="${FROST}" opacity="0.55"/>
  <circle cx="72" cy="52" r="0.95" fill="${ICE}" opacity="0.5"/>
  <circle cx="128" cy="36" r="1.25" fill="#FFFFFF" opacity="0.4"/>
  <circle cx="46" cy="108" r="1.05" fill="${ICE}" opacity="0.45"/>
  <circle cx="102" cy="132" r="0.9" fill="${FROST}" opacity="0.5"/>
  <circle cx="156" cy="96" r="1.1" fill="#FFFFFF" opacity="0.38"/>
</svg>`);

const snowTileB = svgDataUrl(`
<svg xmlns="http://www.w3.org/2000/svg" width="220" height="220" viewBox="0 0 220 220">
  <circle cx="38" cy="44" r="1" fill="#FFFFFF" opacity="0.42"/>
  <circle cx="118" cy="68" r="1.2" fill="${ICE}" opacity="0.48"/>
  <circle cx="188" cy="22" r="0.85" fill="${FROST}" opacity="0.4"/>
  <circle cx="64" cy="156" r="1.15" fill="${ICE}" opacity="0.46"/>
  <circle cx="150" cy="170" r="0.95" fill="#FFFFFF" opacity="0.36"/>
  <circle cx="12" cy="120" r="1.05" fill="${FROST}" opacity="0.44"/>
</svg>`);

const neonRedGlow =
  '0 0 10px rgba(255,45,85,0.55), 0 0 2px rgba(255,45,85,0.9), inset 0 0 14px rgba(255,45,85,0.06)';
const neonRedGlowHover =
  '0 0 16px rgba(255,45,85,0.75), 0 0 4px rgba(255,45,85,1), inset 0 0 18px rgba(255,45,85,0.1)';
const neonGreenGlow =
  '0 0 14px rgba(57,255,136,0.5), 0 0 3px rgba(57,255,136,0.95), inset 0 0 20px rgba(57,255,136,0.04)';

/** Falling snow behind UI; static flakes when prefers-reduced-motion. */
const snowCss = [
  '@keyframes vd-neon-snow-fall-a{from{background-position:0 0}to{background-position:0 360px}}',
  '@keyframes vd-neon-snow-fall-b{from{background-position:0 0}to{background-position:24px 480px}}',
  'body::before{',
  'content:"";position:fixed;inset:0;pointer-events:none;z-index:0;',
  `background-image:url(${snowTileA});background-size:180px 180px;`,
  'opacity:0.5;will-change:background-position;',
  'animation:vd-neon-snow-fall-a 22s linear infinite;',
  '}',
  'body::after{',
  'content:"";position:fixed;inset:0;pointer-events:none;z-index:0;',
  `background-image:url(${snowTileB});background-size:220px 220px;`,
  'opacity:0.32;will-change:background-position;',
  'animation:vd-neon-snow-fall-b 32s linear infinite;',
  '}',
  'body>.container{position:relative;z-index:2;}',
  '@media (prefers-reduced-motion:reduce){',
  'body::before,body::after{animation:none;opacity:0.22;}',
  '}',
].join('');

const skin = {
  name: 'Christmas (Neon)',
  description:
    'Minimal dark holiday skin with neon glow: red deck button outlines, green Twitch chat frame, white and ice-blue text, and subtle falling snow.',
  version: '1.0.2',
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
    snowCss,
    `body{background:${VOID} !important;color:${TEXT} !important}`,
    `#app-menu-left{background:${DEEP} !important;border-bottom:1px solid rgba(125,211,252,0.25) !important;box-shadow:0 1px 0 rgba(57,255,136,0.08)}`,
    `.app-menu-left .menu-button{color:${MIST} !important}`,
    `#twitch-chat-container{background:${DEEP} url(${chatBgTile}) repeat !important;border:2px solid ${NEON_GREEN} !important;box-shadow:${neonGreenGlow} !important}`,
    `#twitch-chat-container .chat-header{background:linear-gradient(180deg, rgba(57,255,136,0.12), rgba(15,22,35,0.95)) !important;border-bottom:1px solid rgba(57,255,136,0.35) !important}`,
    `#twitch-chat-container .chat-title{color:${TEXT} !important;font-weight:700 !important;text-shadow:0 0 12px rgba(125,211,252,0.35)}`,
    `#twitch-chat-container .toggle-chat-btn{background:${SLATE} !important;color:${TEXT} !important;border:1px solid rgba(125,211,252,0.45) !important;box-shadow:0 0 8px rgba(125,211,252,0.2)}`,
    `#twitch-chat-container .toggle-chat-btn:hover{background:${PANEL} !important;border-color:${ICE} !important}`,
    `#twitch-chat-container .toggle-chat-btn .material-icons{color:${ICE} !important}`,
    `.status-indicator,.status-indicator.connected{background:${NEON_GREEN} !important;border:1px solid ${VOID} !important;box-shadow:0 0 8px rgba(57,255,136,0.6)}`,
    `.status-indicator.disconnected{background:${NEON_RED} !important;box-shadow:0 0 8px rgba(255,45,85,0.5)}`,
    `#twitch-chat-messages > div{color:${MIST} !important;background:rgba(17,24,39,0.72) !important;border:1px solid rgba(125,211,252,0.22) !important;border-radius:6px !important}`,
    `#twitch-chat-messages > div strong{color:${TEXT} !important}`,
    `#twitch-chat-messages .activity-message,#twitch-chat-messages div.activity-message,.chat-messages .activity-message{color:${TEXT} !important;background:rgba(36,48,68,0.85) !important;border:1px solid rgba(57,255,136,0.4) !important}`,
    `.chat-messages::-webkit-scrollbar-track{background:${VOID}}`,
    `.chat-messages::-webkit-scrollbar-thumb{background:url(${scrollbarThumb}) repeat-y center/100% auto}`,
    `.master-volume-label{color:${MIST} !important}`,
  ].join(' '),
  components: {
    '.app-menu-logo': {
      filter: 'brightness(1.05) drop-shadow(0 0 6px rgba(125,211,252,0.35))',
    },
    '.app-menu-left .menu-button:hover': {
      background: `${SLATE} !important`,
      color: `${TEXT} !important`,
      'box-shadow': '0 0 10px rgba(125, 211, 252, 0.25)',
    },
    '.app-menu-left .menu-button[aria-expanded="true"]': {
      background: `${SLATE} !important`,
      color: `${ICE} !important`,
    },
    '.hotkey-info': {
      background: `${DEEP} !important`,
      color: `${MIST} !important`,
      border: `1px solid rgba(125,211,252,0.2) !important`,
    },
    '.hotkey-help': { color: `${ICE} !important` },
    '.stat-item': {
      background: `linear-gradient(165deg, ${PANEL}, ${DEEP}) !important`,
      border: `1px solid rgba(125,211,252,0.35) !important`,
      'box-shadow': '0 0 12px rgba(125, 211, 252, 0.12) !important',
    },
    '.stat-label': {
      color: `${MIST} !important`,
    },
    '.stat-value': {
      color: `${TEXT} !important`,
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
    },
    '.recent-label': { color: `${ICE} !important` },
    '.recent-value': { color: `${TEXT} !important` },
    '.sound-controls': {
      background: `${DEEP} !important`,
      border: `1px solid rgba(125,211,252,0.22) !important`,
    },
    '.main-content': {
      background: `linear-gradient(165deg, ${VOID} 0%, ${PANEL} 55%, ${DEEP} 100%) !important`,
      border: `1px solid rgba(125,211,252,0.18) !important`,
      'box-shadow': 'inset 0 0 40px rgba(0,0,0,0.35) !important',
    },
    '.queue-control-widget': {
      background: `${PANEL} !important`,
      border: `1px solid rgba(125,211,252,0.35) !important`,
      'box-shadow': '0 0 16px rgba(125, 211, 252, 0.15) !important',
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
    },
    '.drag-toggle-btn.unlocked': {
      background: `${DEEP} !important`,
      color: `${NEON_GREEN} !important`,
      'border-color': `${NEON_GREEN} !important`,
      'box-shadow': '0 0 10px rgba(57,255,136,0.35)',
    },
    '.drag-status': {
      color: `${MIST} !important`,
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
      'box-shadow': `${neonRedGlow} !important`,
      transition: 'box-shadow 140ms ease, border-color 140ms ease, background-color 140ms ease',
    },
    '.sound-card:hover': {
      background: `${SLATE} !important`,
      'box-shadow': `${neonRedGlowHover} !important`,
      'border-color': `${NEON_RED} !important`,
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
    },
    '.sound-hotkey': {
      color: `${VOID} !important`,
      background: `${ICE} !important`,
      border: `1px solid ${NEON_RED} !important`,
      'box-shadow': '0 0 8px rgba(125, 211, 252, 0.35)',
    },
    '#twitch-stats-container': {
      background: `url(${frostTile}) repeat, linear-gradient(165deg, ${DEEP}, ${PANEL}) !important`,
      border: `1px solid rgba(125,211,252,0.28) !important`,
    },
    '.chat-messages': {
      background: `${DEEP} !important`,
      color: `${MIST} !important`,
    },
    '.activity-message,.chat-messages .activity-message,#twitch-chat-messages .activity-message': {
      color: `${TEXT} !important`,
      background: 'rgba(36,48,68,0.85) !important',
      border: `1px solid rgba(57,255,136,0.4) !important`,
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
      background: 'var(--master-volume-track) !important',
    },
    '#master-volume-input[type=\'range\']': {
      background: 'var(--master-volume-track) !important',
    },
    'input[type=\'range\']::-webkit-slider-thumb': {
      background: `url(${sliderThumb}) no-repeat center / contain`,
      'box-shadow': '0 0 8px rgba(125, 211, 252, 0.45) !important',
    },
    'input[type=\'range\']::-moz-range-thumb': {
      background: `url(${sliderThumb}) no-repeat center / contain`,
    },
    '#master-volume-input[type=\'range\']::-webkit-slider-thumb': {
      background: `${ICE} !important`,
      'background-image': 'none !important',
      border: `2px solid ${NEON_RED} !important`,
      'box-shadow': '0 0 8px rgba(125, 211, 252, 0.5)',
    },
    '#master-volume-input[type=\'range\']::-moz-range-thumb': {
      background: `${ICE} !important`,
      'background-image': 'none !important',
      border: `2px solid ${NEON_RED} !important`,
    },
  },
};

fs.writeFileSync(OUT, `${JSON.stringify(skin, null, 2)}\n`);
console.log('Wrote', OUT);