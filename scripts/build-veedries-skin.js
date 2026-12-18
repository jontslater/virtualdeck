#!/usr/bin/env node
/**
 * Builds skins/veedries.json — Virtualdeck Veedries edition skin.
 * Run: node scripts/build-veedries-skin.js
 */
'use strict';

const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const ASSETS = path.join(ROOT, 'skins', 'veedries-assets');
const OUT = path.join(ROOT, 'skins', 'veedries.json');

// Lightened deep slate / indigo-purple surfaces (same accent palette)
const BASE = '#16142A';
const PANEL = '#1E1B38';
const RAISE = '#332066';
const RAISE_HI = '#3D2878';
const SILVER = '#D0D2D3';
const WHITE = '#FFFFFF';
const CYAN = '#41C4EC';
const CYAN_HOVER = '#7EE9F9';
const MINT = '#93EFDC';
const NAVY = '#15224A';
const YELLOW = '#F4CE25';
const LIME = '#C2FE13';
const PURPLE = '#5D3FFF';
const PINK = '#DB80B1';

function svgDataUrl(fileName) {
  const raw = fs.readFileSync(path.join(ASSETS, fileName), 'utf8');
  const compact = raw.replace(/\s+/g, ' ').trim();
  return `data:image/svg+xml;base64,${Buffer.from(compact).toString('base64')}`;
}

function inlineSvgDataUrl(svg) {
  const compact = svg.replace(/\s+/g, ' ').trim();
  return `data:image/svg+xml;base64,${Buffer.from(compact).toString('base64')}`;
}

const logo = svgDataUrl('v-lightbulb-logo.svg');

const chatBg = inlineSvgDataUrl(`
<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96" viewBox="0 0 96 96">
  <rect width="96" height="96" fill="${PANEL}"/>
  <g opacity="0.14" fill="none" stroke="${WHITE}" stroke-width="1.5">
    <path d="M48 18 C36 18 28 28 28 40 C28 48 32 54 36 58 L36 64 L60 64 L60 58 C64 54 68 48 68 40 C68 28 60 18 48 18 Z"/>
    <path d="M40 36 L48 54 L56 36" stroke-width="2.2"/>
  </g>
  <rect x="70" y="58" width="3" height="3" fill="${CYAN}" opacity="0.22"/>
  <rect x="18" y="70" width="3" height="3" fill="${YELLOW}" opacity="0.2"/>
</svg>`);

const scrollbarThumb = inlineSvgDataUrl(`
<svg xmlns="http://www.w3.org/2000/svg" width="10" height="48" viewBox="0 0 10 48">
  <rect width="10" height="48" fill="${SILVER}" stroke="#000000" stroke-width="1.5"/>
  <rect x="2" y="6" width="6" height="4" fill="${CYAN}"/>
</svg>`);

const sliderThumb = inlineSvgDataUrl(`
<svg xmlns="http://www.w3.org/2000/svg" width="22" height="22" viewBox="0 0 22 22">
  <rect x="2" y="2" width="18" height="18" fill="${CYAN}" stroke="#000000" stroke-width="2"/>
  <rect x="7" y="7" width="8" height="8" fill="${NAVY}"/>
</svg>`);

const css = [
  `body{background:${BASE} !important;color:${WHITE} !important}`,
  `body>.container,.app-shell,#app-root{position:relative;z-index:2}`,
  `#app-menu-left{background:${PANEL} !important;border-bottom:3px solid #000 !important;box-shadow:0 4px 0 rgba(0,0,0,0.4)}`,
  `.app-menu-left .menu-button{color:${SILVER} !important;font-weight:800 !important;text-transform:uppercase;letter-spacing:0.04em}`,
  `.app-menu-left .menu-button:hover,.app-menu-left .menu-button[aria-expanded="true"]{background:${CYAN} !important;color:${NAVY} !important;border:2px solid #000 !important;box-shadow:3px 3px 0 #000}`,
  `#twitch-chat-container{background:${PANEL} url(${chatBg}) repeat !important;border:3px solid #000 !important;box-shadow:5px 5px 0 rgba(0,0,0,0.45) !important;border-radius:0 !important}`,
  `#twitch-chat-container .chat-header{background:${RAISE} !important;border-bottom:3px solid #000 !important}`,
  `#twitch-chat-container .chat-title{color:${WHITE} !important;font-weight:900 !important;text-transform:uppercase;letter-spacing:0.06em;text-shadow:2px 2px 0 #000}`,
  `#twitch-chat-container .toggle-chat-btn{background:${SILVER} !important;color:#000 !important;border:2px solid #000 !important;border-radius:0 !important;box-shadow:3px 3px 0 #000}`,
  `#twitch-chat-container .toggle-chat-btn:hover{background:${CYAN} !important;color:${NAVY} !important}`,
  `.status-indicator,.status-indicator.connected{background:${LIME} !important;border:2px solid #000 !important;box-shadow:none !important}`,
  `.status-indicator.disconnected{background:${PINK} !important;border:2px solid #000 !important}`,
  `#twitch-chat-messages > div{color:${SILVER} !important;background:rgba(51,32,102,0.55) !important;border:2px solid #000 !important;border-radius:0 !important}`,
  `#twitch-chat-messages > div strong{color:${CYAN} !important}`,
  `#twitch-chat-messages .activity-message,.chat-messages .activity-message{color:#000 !important;background:${YELLOW} !important;border:2px solid #000 !important;font-weight:800 !important}`,
  `.chat-messages::-webkit-scrollbar-track{background:${PANEL}}`,
  `.chat-messages::-webkit-scrollbar-thumb{background:url(${scrollbarThumb}) repeat-y center/100% auto}`,
  `.master-volume-label{color:${SILVER} !important}`,
].join(' ');

const skin = {
  name: 'Veedries',
  description:
    'Virtualdeck Veedries edition — lightened deep slate/indigo surfaces, official V-in-lightbulb emblem, pixel cyan accents, chunky silver deck buttons.',
  version: '1.1.0',
  author: 'VirtualDeck × Veedries',
  variables: {
    '--bg-primary': BASE,
    '--bg-secondary': PANEL,
    '--bg-tertiary': RAISE,
    '--bg-quaternary': RAISE_HI,
    '--bg-quinary': CYAN,
    '--text-primary': WHITE,
    '--text-secondary': SILVER,
    '--text-tertiary': CYAN,
    '--text-quaternary': YELLOW,
    '--text-quinary': LIME,
    '--border-primary': '#000000',
    '--border-secondary': CYAN,
    '--border-tertiary': YELLOW,
    '--border-quaternary': PURPLE,
    '--accent-primary': CYAN,
    '--accent-secondary': YELLOW,
    '--accent-tertiary': LIME,
    '--accent-quaternary': PINK,
    '--hover-bg': RAISE_HI,
    '--active-bg': PANEL,
    '--focus-bg': RAISE_HI,
    '--shadow-color': 'rgba(0,0,0,0.45)',
    '--shadow-hover': 'rgba(65,196,236,0.45)',
    '--success-color': LIME,
    '--warning-color': YELLOW,
    '--error-color': PINK,
    '--info-color': CYAN,
    '--master-volume-track': RAISE,
    '--master-volume-thumb': CYAN,
  },
  css,
  components: {
    '.app-menu-logo': {
      filter: 'none',
      width: '36px',
      height: '36px',
      'border-radius': '0',
      'object-fit': 'contain',
      background: `url(${logo}) center / contain no-repeat`,
    },
    '.hotkey-info': {
      background: `${PANEL} !important`,
      color: `${SILVER} !important`,
      border: '2px solid #000 !important',
      'border-radius': '0 !important',
      'box-shadow': '3px 3px 0 #000',
    },
    '.hotkey-help': {
      color: `${CYAN} !important`,
      'font-weight': '800 !important',
    },
    '.stat-item': {
      background: `${RAISE} !important`,
      border: '3px solid #000 !important',
      'border-radius': '0 !important',
      'box-shadow': '4px 4px 0 #000 !important',
    },
    '.stat-label': {
      color: `${SILVER} !important`,
      'text-transform': 'uppercase',
      'font-weight': '800 !important',
      'letter-spacing': '0.05em',
    },
    '.stat-value': {
      color: `${CYAN} !important`,
      'font-weight': '900 !important',
      'text-shadow': '2px 2px 0 #000',
    },
    '.stat-toggle-button': {
      background: `${SILVER} !important`,
      border: '2px solid #000 !important',
      color: '#000 !important',
      'border-radius': '0 !important',
      'box-shadow': '2px 2px 0 #000',
    },
    '#recent-activity-container, #recent-activity-container > div': {
      background: `${PANEL} !important`,
      border: '2px solid #000 !important',
      'border-radius': '0 !important',
    },
    '.recent-label': {
      color: `${YELLOW} !important`,
      'font-weight': '800 !important',
    },
    '.recent-value': {
      color: `${WHITE} !important`,
    },
    '.sound-controls': {
      background: `${PANEL} !important`,
      border: '3px solid #000 !important',
      'border-radius': '0 !important',
      'box-shadow': '4px 4px 0 #000',
    },
    '.main-content': {
      background: `linear-gradient(165deg, ${BASE} 0%, ${PANEL} 55%, ${RAISE} 100%) !important`,
      border: '3px solid #000 !important',
      'border-radius': '0 !important',
      'box-shadow': 'inset 0 0 0 1px rgba(65,196,236,0.12) !important',
    },
    '.queue-control-widget': {
      background: `${RAISE} !important`,
      border: '3px solid #000 !important',
      'border-radius': '0 !important',
      'box-shadow': '4px 4px 0 #000 !important',
    },
    '.queue-widget-title': {
      color: `${CYAN} !important`,
      'font-weight': '900 !important',
      'text-transform': 'uppercase',
    },
    '.queue-widget-status': {
      background: `${PANEL} !important`,
      color: `${WHITE} !important`,
      border: '2px solid #000 !important',
    },
    '.queue-widget-btn, .page-btn': {
      background: `${SILVER} !important`,
      color: '#000 !important',
      border: '2px solid #000 !important',
      'border-radius': '0 !important',
      'font-weight': '900 !important',
      'text-transform': 'uppercase',
      'box-shadow': '3px 3px 0 #000',
    },
    '.queue-widget-btn:hover, .page-btn:hover': {
      background: `${CYAN} !important`,
      color: `${NAVY} !important`,
    },
    '.pagination-indicator': {
      color: `${YELLOW} !important`,
      'font-weight': '800 !important',
    },
    '.drag-toggle-btn': {
      border: '2px solid #000 !important',
      background: `${SILVER} !important`,
      color: '#000 !important',
      'border-radius': '0 !important',
      'box-shadow': '3px 3px 0 #000',
      'font-weight': '900 !important',
    },
    '.drag-toggle-btn.unlocked': {
      background: `${LIME} !important`,
      color: '#000 !important',
      'border-color': '#000 !important',
    },
    '.drag-status': {
      color: `${SILVER} !important`,
    },
    '.add-card': {
      background: `${RAISE_HI} !important`,
      border: `3px dashed ${CYAN} !important`,
      color: `${CYAN} !important`,
      'border-radius': '0 !important',
      'box-shadow': '4px 4px 0 #000',
      'font-weight': '900 !important',
      'text-transform': 'uppercase',
    },
    '.sound-card': {
      background: `${SILVER} !important`,
      border: '3px solid #000 !important',
      'border-radius': '0 !important',
      'box-shadow': '4px 4px 0 #000 !important',
      transition: 'transform 80ms steps(2), box-shadow 80ms steps(2), background-color 80ms steps(2)',
    },
    '.sound-card:hover': {
      background: `${CYAN_HOVER} !important`,
      'box-shadow': `6px 6px 0 #000, 0 0 0 2px ${MINT} !important`,
      transform: 'translate(-1px, -1px)',
      'border-color': '#000 !important',
    },
    '.delete-x-button': {
      background: `${PINK} !important`,
      color: `${WHITE} !important`,
      border: '2px solid #000 !important',
      'border-radius': '0 !important',
      'box-shadow': '2px 2px 0 #000',
    },
    '.edit-button': {
      background: `${YELLOW} !important`,
      color: '#000 !important',
      border: '2px solid #000 !important',
      'border-radius': '0 !important',
      'font-weight': '900 !important',
      'box-shadow': '2px 2px 0 #000',
    },
    '.sound-type': {
      color: `${NAVY} !important`,
      'font-weight': '800 !important',
      'text-transform': 'uppercase',
    },
    '.sound-name': {
      color: '#000 !important',
      'font-weight': '900 !important',
      'text-transform': 'uppercase',
      'letter-spacing': '0.03em',
      '-webkit-text-stroke': '0',
      'text-shadow': `1px 0 0 ${WHITE}, -1px 0 0 ${WHITE}, 0 1px 0 ${WHITE}, 0 -1px 0 ${WHITE}`,
    },
    '.sound-hotkey': {
      color: `${NAVY} !important`,
      background: `${CYAN} !important`,
      border: '2px solid #000 !important',
      'border-radius': '0 !important',
      'font-weight': '900 !important',
      'box-shadow': '2px 2px 0 #000',
    },
    '#twitch-stats-container': {
      background: `${PANEL} !important`,
      border: '3px solid #000 !important',
      'border-radius': '0 !important',
      'box-shadow': '4px 4px 0 #000 !important',
    },
    '.chat-messages': {
      background: `${PANEL} !important`,
      color: `${SILVER} !important`,
    },
    '.activity-message,.chat-messages .activity-message,#twitch-chat-messages .activity-message': {
      color: '#000 !important',
      background: `${YELLOW} !important`,
      border: '2px solid #000 !important',
    },
    body: {
      background: `${BASE} !important`,
      color: `${WHITE} !important`,
    },
    '.selection-option': {
      background: `${RAISE} !important`,
      border: '2px solid #000 !important',
      'border-radius': '0 !important',
    },
    '.modal-content': {
      background: `${PANEL} !important`,
      color: `${WHITE} !important`,
      border: `3px solid ${CYAN} !important`,
      'border-radius': '0 !important',
      'box-shadow': '6px 6px 0 #000',
    },
    '.option-description': {
      color: `${SILVER} !important`,
    },
    '.option-title': {
      color: `${CYAN} !important`,
      'font-weight': '900 !important',
    },
    '#volume-value': {
      color: `${CYAN} !important`,
      'font-weight': '900 !important',
    },
    "#volume-input[type='range']": {
      background: `${RAISE} !important`,
    },
    "#master-volume-input[type='range']": {
      background: `${RAISE} !important`,
    },
    "input[type='range']::-webkit-slider-thumb": {
      background: `url(${sliderThumb}) no-repeat center / contain`,
      'box-shadow': 'none !important',
      'border-radius': '0 !important',
    },
    "input[type='range']::-moz-range-thumb": {
      background: `url(${sliderThumb}) no-repeat center / contain`,
      'border-radius': '0 !important',
    },
    "#master-volume-input[type='range']::-webkit-slider-thumb": {
      background: `${CYAN} !important`,
      'background-image': 'none !important',
      border: '2px solid #000 !important',
      'border-radius': '0 !important',
      'box-shadow': '2px 2px 0 #000',
    },
    "#master-volume-input[type='range']::-moz-range-thumb": {
      background: `${CYAN} !important`,
      'background-image': 'none !important',
      border: '2px solid #000 !important',
      'border-radius': '0 !important',
    },
  },
};

// Apply logo via CSS on .app-menu-logo (img.src may still be logo.png; hide bitmap when skin sets background)
skin.css += ` .app-menu-logo{background-image:url(${logo}) !important;background-size:contain !important;background-repeat:no-repeat !important;background-position:center !important;width:36px !important;height:36px !important;padding:0 !important;object-position:-9999px !important;overflow:hidden !important}`;

fs.writeFileSync(OUT, `${JSON.stringify(skin, null, 2)}\n`, 'utf8');
console.log('Wrote', OUT, `(${Math.round(fs.statSync(OUT).size / 1024)} KB)`);
