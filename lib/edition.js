'use strict';

/**
 * Standalone friend-test edition branding for this branch.
 * Keep main-line releases on the default VirtualDeck identity.
 */
const VEEDRIES_EDITION = Object.freeze({
  id: 'veedries',
  /** Exact product branding for this standalone build. */
  displayName: 'Virtualdeck Veedries edition',
  shortLabel: 'Veedries edition',
  windowTitle: 'Virtualdeck Veedries edition',
  /** Skin id under skins/veedries.json */
  defaultThemeId: 'veedries',
  installerSuffix: 'VeedriesEdition',
  /** Branding handed to the shared Chat Games overlay styles. */
  chatOverlayBrand: {
    name: 'Veedries',
    host: 'Vee',
    logo: '/chat-games-styles/assets/v-lightbulb-logo.svg',
    cleanLabel: 'Clean VeeDries',
    titles: { cozy: 'Vee’s cozy corner' },
  },
  splashMinMs: 1400,
  splashFailsafeMs: 12000,
});

function isVeedriesEdition() {
  return true;
}

function getEdition() {
  return VEEDRIES_EDITION;
}

function resolveDefaultTheme(existingTheme) {
  const t = String(existingTheme || '').trim();
  if (!t || t === 'null' || t === 'undefined') {
    return VEEDRIES_EDITION.defaultThemeId;
  }
  return t;
}

module.exports = {
  VEEDRIES_EDITION,
  isVeedriesEdition,
  getEdition,
  resolveDefaultTheme,
};
