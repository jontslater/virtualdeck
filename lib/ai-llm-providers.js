/**
 * Shared BYOK LLM provider registry (Raven + in-app AI features).
 */

const AI_LLM_PROVIDERS = Object.freeze({
  openai: {
    id: 'openai',
    label: 'OpenAI (ChatGPT)',
    envProvider: 'openai',
    defaultModel: 'gpt-4o',
    visionModel: 'gpt-4o',
    models: ['gpt-4o', 'gpt-4o-mini', 'gpt-6-luna'],
    keyPlaceholder: 'sk-…',
    consoleUrl: 'https://platform.openai.com/api-keys',
    testHostname: 'api.openai.com',
  },
  anthropic: {
    id: 'anthropic',
    label: 'Anthropic (Claude)',
    envProvider: 'anthropic',
    defaultModel: 'claude-sonnet-4-20250514',
    visionModel: 'claude-sonnet-4-20250514',
    models: [
      'claude-sonnet-4-20250514',
      'claude-3-5-sonnet-20241022',
      'claude-3-5-haiku-20241022',
    ],
    keyPlaceholder: 'sk-ant-…',
    consoleUrl: 'https://console.anthropic.com/settings/keys',
    testHostname: 'api.anthropic.com',
  },
  xai: {
    id: 'xai',
    label: 'xAI (Grok)',
    envProvider: 'xai',
    defaultModel: 'grok-2-vision-1212',
    visionModel: 'grok-2-vision-1212',
    models: ['grok-2-vision-1212', 'grok-2-latest', 'grok-beta'],
    keyPlaceholder: 'xai-…',
    consoleUrl: 'https://console.x.ai/',
    testHostname: 'api.x.ai',
  },
  together: {
    id: 'together',
    label: 'Together AI',
    envProvider: 'together',
    defaultModel: 'meta-llama/Llama-3.2-90B-Vision-Instruct-Turbo',
    visionModel: 'meta-llama/Llama-3.2-90B-Vision-Instruct-Turbo',
    models: [
      'meta-llama/Llama-3.2-90B-Vision-Instruct-Turbo',
      'meta-llama/Llama-Vision-Free',
      'Qwen/Qwen2.5-VL-72B-Instruct-Turbo',
    ],
    keyPlaceholder: 'together-…',
    consoleUrl: 'https://api.together.ai/settings/api-keys',
    testHostname: 'api.together.xyz',
  },
});

const PROVIDER_ORDER = ['openai', 'anthropic', 'xai', 'together'];

function normalizeLlmProviderId(raw) {
  const s = String(raw || 'openai').trim().toLowerCase();
  if (s === 'grok' || s === 'x-ai') return 'xai';
  if (AI_LLM_PROVIDERS[s]) return s;
  return 'openai';
}

function getLlmProvider(id) {
  return AI_LLM_PROVIDERS[normalizeLlmProviderId(id)];
}

function listLlmProviders() {
  return PROVIDER_ORDER.map((id) => ({ ...AI_LLM_PROVIDERS[id] }));
}

function resolveLlmModel(providerId, model) {
  const provider = getLlmProvider(providerId);
  const m = String(model || '').trim();
  if (m && provider.models.includes(m)) return m;
  if (m) return m;
  return provider.defaultModel;
}

function resolveVisionModel(providerId, model) {
  const provider = getLlmProvider(providerId);
  const m = String(model || '').trim();
  if (provider.visionModel && (!m || provider.models.includes(m))) {
    if (m && m.includes('vision')) return m;
    if (m && provider.visionModel === m) return m;
  }
  return provider.visionModel || resolveLlmModel(providerId, model);
}

function publicLlmSettingsFromEnv(env) {
  const provider = normalizeLlmProviderId(env.LLM_PROVIDER);
  const providerDef = getLlmProvider(provider);
  const model = resolveLlmModel(provider, env.LLM_MODEL);
  const hasKey = Boolean(String(env.LLM_API_KEY || '').trim());
  return {
    provider,
    providerLabel: providerDef.label,
    model,
    models: [...providerDef.models],
    hasApiKey: hasKey,
    configured: hasKey,
    visionModel: resolveVisionModel(provider, model),
  };
}

module.exports = {
  AI_LLM_PROVIDERS,
  PROVIDER_ORDER,
  normalizeLlmProviderId,
  getLlmProvider,
  listLlmProviders,
  resolveLlmModel,
  resolveVisionModel,
  publicLlmSettingsFromEnv,
};