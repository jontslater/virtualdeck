'use strict';

const fs = require('fs');
const path = require('path');

const MODEL_SIZES = ['tiny', 'base'];

function defaultPromisesRecapConfig() {
  return {
    enabled: false,
    modelSize: 'tiny',
    retention: 'after_recap',
    micDeviceId: '',
    paused: false,
    muted: false,
    lastOpenedRecapId: null,
  };
}

function normalizePromisesRecapConfig(raw) {
  const base = defaultPromisesRecapConfig();
  if (!raw || typeof raw !== 'object') return base;
  const enabled = !!raw.enabled;
  const modelSize = MODEL_SIZES.includes(raw.modelSize) ? raw.modelSize : base.modelSize;
  const retention = ['after_recap', '7d', '30d'].includes(raw.retention)
    ? raw.retention
    : base.retention;
  return {
    ...base,
    enabled,
    modelSize,
    retention,
    micDeviceId: String(raw.micDeviceId || ''),
    paused: !!raw.paused,
    muted: !!raw.muted,
    lastOpenedRecapId: raw.lastOpenedRecapId || null,
  };
}

function readPromisesRecapFromPreferences(getStoredPreferences) {
  const prefs = typeof getStoredPreferences === 'function' ? getStoredPreferences() : {};
  return normalizePromisesRecapConfig(prefs.promisesRecap);
}

function writePromisesRecapToPreferences(getStoredPreferences, saveStoredPreferences, patch) {
  const prefs = typeof getStoredPreferences === 'function' ? getStoredPreferences() : {};
  const next = normalizePromisesRecapConfig({ ...prefs.promisesRecap, ...patch });
  saveStoredPreferences({ ...prefs, promisesRecap: next });
  return next;
}

function getPromisesRecapDataDir(userDataPath) {
  return path.join(userDataPath, 'promises-recap');
}

function ensurePromisesRecapDirs(userDataPath) {
  const root = getPromisesRecapDataDir(userDataPath);
  for (const sub of ['', 'models', 'sessions', 'recaps']) {
    const p = sub ? path.join(root, sub) : root;
    if (!fs.existsSync(p)) fs.mkdirSync(p, { recursive: true });
  }
  return root;
}

const ESTIMATED_COST_HINT = 'About 1 AI call per stream (only flagged mic snippets; local speech-to-text is free).';

module.exports = {
  MODEL_SIZES,
  defaultPromisesRecapConfig,
  normalizePromisesRecapConfig,
  readPromisesRecapFromPreferences,
  writePromisesRecapToPreferences,
  getPromisesRecapDataDir,
  ensurePromisesRecapDirs,
  ESTIMATED_COST_HINT,
};