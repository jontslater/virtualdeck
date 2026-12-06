/**
 * Read/write shared LLM settings in userData/raven.env (BYOK).
 */

const fs = require('fs');
const { AIConfigManager } = require('./ai-config');
const {
  normalizeLlmProviderId,
  getLlmProvider,
  resolveLlmModel,
  publicLlmSettingsFromEnv,
} = require('./ai-llm-providers');

function readLlmEnv(configManager) {
  const mgr = configManager || new AIConfigManager();
  return mgr.readConfig();
}

function getPublicLlmSettings(configManager) {
  const env = readLlmEnv(configManager);
  return publicLlmSettingsFromEnv(env);
}

function applyLlmSettings(configManager, updates = {}) {
  const mgr = configManager || new AIConfigManager();
  const env = mgr.readConfig();
  const provider = updates.provider != null ? normalizeLlmProviderId(updates.provider) : normalizeLlmProviderId(env.LLM_PROVIDER);
  const providerDef = getLlmProvider(provider);
  const model =
    updates.model != null
      ? resolveLlmModel(provider, updates.model)
      : resolveLlmModel(provider, env.LLM_MODEL);

  const patch = {
    LLM_PROVIDER: providerDef.envProvider,
    LLM_MODEL: model,
  };
  if (updates.apiKey !== undefined) {
    const key = String(updates.apiKey || '').trim();
    if (key) patch.LLM_API_KEY = key;
  }
  const ok = mgr.writeConfig(patch);
  if (!ok) return { success: false, error: 'Failed to write settings' };
  return { success: true, settings: publicLlmSettingsFromEnv(mgr.readConfig()) };
}

function readLlmApiKey(configManager) {
  const env = readLlmEnv(configManager);
  return String(env.LLM_API_KEY || '').trim();
}

module.exports = {
  getPublicLlmSettings,
  applyLlmSettings,
  readLlmApiKey,
};