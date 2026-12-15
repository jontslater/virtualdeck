'use strict';

const CHRISTMAS_NEON_SKIN_ID = 'christmas-neon';
const SNOW_OFF_HTML_CLASS = 'vd-christmas-neon-snow-off';
const STORAGE_KEY = 'virtualdeck-christmas-neon-snow-v1';
const UI_SETTINGS_KEY = 'christmasNeonSnow';

function isChristmasNeonSkin(themeId) {
  return themeId === CHRISTMAS_NEON_SKIN_ID;
}

/** Default ON when unset. */
function normalizeChristmasNeonSnowEnabled(value) {
  if (value === false || value === 'false' || value === 0 || value === '0') {
    return false;
  }
  if (value === true || value === 'true' || value === 1 || value === '1') {
    return true;
  }
  return true;
}

function shouldApplySnowOffClass(themeId, snowEnabled) {
  return isChristmasNeonSkin(themeId) && !snowEnabled;
}

function shouldShowSnowToggle(themeId) {
  return isChristmasNeonSkin(themeId);
}

function readLocalStorageSnowEnabled() {
  if (typeof localStorage === 'undefined') {
    return null;
  }
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw === null) return null;
    return normalizeChristmasNeonSnowEnabled(raw);
  } catch (_e) {
    return null;
  }
}

const api = {
  CHRISTMAS_NEON_SKIN_ID,
  SNOW_OFF_HTML_CLASS,
  STORAGE_KEY,
  UI_SETTINGS_KEY,
  isChristmasNeonSkin,
  normalizeChristmasNeonSnowEnabled,
  shouldApplySnowOffClass,
  shouldShowSnowToggle,
  readLocalStorageSnowEnabled,
};

if (typeof module !== 'undefined' && module.exports) {
  module.exports = api;
} else {
  globalThis.vdChristmasNeonSnow = api;
}