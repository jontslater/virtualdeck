/**
 * Orchestrates subathon rule extraction via configured LLM.
 */

const { completeJsonLlm } = require('./ai-llm-client');
const { getPublicLlmSettings, readLlmApiKey } = require('./ai-llm-settings');
const {
  SUBATHON_EXTRACT_SYSTEM,
  parseSubathonExtractJson,
  buildSubathonConfirmPreview,
} = require('./subathon-ai-extract');

function userPromptFromText(text) {
  return `Extract subathon timer reward settings from this description:\n\n${String(text || '').trim()}`;
}

function userPromptFromImage() {
  return 'Extract subathon timer reward settings from this image (tiers, bits, follow/raid if shown).';
}

async function extractSubathonRules({ text, imageDataUrl, configManager }, opts = {}) {
  const settings = getPublicLlmSettings(configManager);
  const apiKey = readLlmApiKey(configManager);
  if (!apiKey) {
    return { ok: false, error: 'NO_API_KEY', message: 'Add an LLM API key in Settings → Preferences → AI provider.' };
  }
  if (imageDataUrl && !settings.visionModel) {
    return { ok: false, error: 'NO_VISION', message: 'Selected provider/model does not support vision.' };
  }

  const userText = text ? userPromptFromText(text) : userPromptFromImage();
  const llm = await completeJsonLlm(
    {
      provider: settings.provider,
      model: settings.model,
      apiKey,
      system: SUBATHON_EXTRACT_SYSTEM,
      userText,
      imageDataUrl: imageDataUrl || undefined,
    },
    opts,
  );
  if (!llm.ok) {
    return { ok: false, error: 'LLM_FAILED', message: llm.error || 'Extraction failed' };
  }

  const parsed = parseSubathonExtractJson(llm.json);
  const preview = buildSubathonConfirmPreview(parsed, llm.json);
  return {
    ok: true,
    preview,
    provider: llm.provider,
    model: llm.model,
  };
}

module.exports = { extractSubathonRules, userPromptFromText, userPromptFromImage };