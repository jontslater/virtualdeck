'use strict';

const { normalizePopoutsConfig, defaultPopoutsConfig } = require('./definitions');

function readPopoutsFromPreferences(getStoredPreferences) {
  const prefs = typeof getStoredPreferences === 'function' ? getStoredPreferences() : {};
  return normalizePopoutsConfig(prefs.popouts);
}

function writePopoutsToPreferences(saveStoredPreferences, getStoredPreferences, popoutsConfig) {
  const prefs = typeof getStoredPreferences === 'function' ? getStoredPreferences() : {};
  const next = {
    ...prefs,
    popouts: normalizePopoutsConfig(popoutsConfig || defaultPopoutsConfig()),
  };
  if (typeof saveStoredPreferences === 'function') saveStoredPreferences(next);
  return next.popouts;
}

function patchPopoutsConfig(getStoredPreferences, saveStoredPreferences, patchFn) {
  const current = readPopoutsFromPreferences(getStoredPreferences);
  const next = normalizePopoutsConfig(typeof patchFn === 'function' ? patchFn(current) : current);
  writePopoutsToPreferences(saveStoredPreferences, getStoredPreferences, next);
  return next;
}

function getPopoutEntry(config, id) {
  return config.entries.find((e) => e.id === id) || null;
}

module.exports = {
  readPopoutsFromPreferences,
  writePopoutsToPreferences,
  patchPopoutsConfig,
  getPopoutEntry,
};